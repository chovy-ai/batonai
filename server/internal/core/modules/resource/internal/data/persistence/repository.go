// Package persistence implements PostgreSQL storage for the resource module.
package persistence

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
	bizresource "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/resource"
	bizupload "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/upload"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
)

// Repository implements biz/resource.Store and biz/upload.Store over PostgreSQL.
type Repository struct {
	store store.Service
	q     *Queries
}

var (
	_ bizresource.Store = (*Repository)(nil)
	_ bizupload.Store   = (*Repository)(nil)
)

// NewRepository constructs a Repository backed by s.
func NewRepository(s store.Service) *Repository {
	return &Repository{store: s, q: New(s.Pool())}
}

// GetResource reads a non-deleted resource by ID.
func (r *Repository) GetResource(ctx context.Context, id string) (contract.Resource, bool, error) {
	row, err := r.q.GetResource(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Resource{}, false, nil
		}
		return contract.Resource{}, false, fmt.Errorf("query resource %q: %w", id, err)
	}
	return resourceFromRow(row.ID, row.Namespace, row.Name, row.MimeType, row.Size, row.Sha256, row.ObjectKey, row.Visibility, row.Meta, row.CreatedAt), true, nil
}

// BatchGetResources reads all non-deleted resources matching ids.
func (r *Repository) BatchGetResources(ctx context.Context, ids []string) ([]contract.Resource, error) {
	rows, err := r.q.BatchGetResources(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("batch query resources: %w", err)
	}
	out := make([]contract.Resource, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		out = append(out, resourceFromRow(row.ID, row.Namespace, row.Name, row.MimeType, row.Size, row.Sha256, row.ObjectKey, row.Visibility, row.Meta, row.CreatedAt))
	}
	return out, nil
}

// FindResourceByDigest finds an existing non-deleted resource for content deduplication.
func (r *Repository) FindResourceByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error) {
	row, err := r.q.FindResourceByDigest(ctx, FindResourceByDigestParams{
		Namespace:  namespace,
		Visibility: string(vis),
		Sha256:     digest,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return contract.Resource{}, false, nil
		}
		return contract.Resource{}, false, fmt.Errorf("query resource by digest: %w", err)
	}
	return resourceFromRow(row.ID, row.Namespace, row.Name, row.MimeType, row.Size, row.Sha256, row.ObjectKey, row.Visibility, row.Meta, row.CreatedAt), true, nil
}

// InsertResource inserts a finalized resource idempotently by ID.
func (r *Repository) InsertResource(ctx context.Context, res *contract.Resource) (contract.Resource, error) {
	return insertOrReadResource(ctx, r.q, res)
}

// SoftDeleteResource marks a resource deleted idempotently.
func (r *Repository) SoftDeleteResource(ctx context.Context, id string, deletedAt time.Time) error {
	if err := r.q.SoftDeleteResource(ctx, SoftDeleteResourceParams{ID: id, DeletedAt: &deletedAt}); err != nil {
		return fmt.Errorf("soft delete resource %q: %w", id, err)
	}
	return nil
}

// GetUpload reads an upload session by ID.
func (r *Repository) GetUpload(ctx context.Context, id string) (bizupload.Record, bool, error) {
	row, err := r.q.GetUpload(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return bizupload.Record{}, false, nil
		}
		return bizupload.Record{}, false, fmt.Errorf("query upload %q: %w", id, err)
	}
	return uploadFromModel(&row), true, nil
}

// GetUploadByResourceID reads an upload session bound to resourceID.
func (r *Repository) GetUploadByResourceID(ctx context.Context, resourceID string) (bizupload.Record, bool, error) {
	row, err := r.q.GetUploadByResourceID(ctx, resourceID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return bizupload.Record{}, false, nil
		}
		return bizupload.Record{}, false, fmt.Errorf("query upload by resource_id %q: %w", resourceID, err)
	}
	return uploadFromModel(&row), true, nil
}

// FindPendingUploadByDigest returns the latest unexpired pending upload for the same content.
func (r *Repository) FindPendingUploadByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string, now time.Time) (bizupload.Record, bool, error) {
	row, err := r.q.FindPendingUploadByDigest(ctx, FindPendingUploadByDigestParams{
		Namespace:  namespace,
		Visibility: string(vis),
		Sha256:     digest,
		ExpiresAt:  now,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return bizupload.Record{}, false, nil
		}
		return bizupload.Record{}, false, fmt.Errorf("query pending upload by digest: %w", err)
	}
	return uploadFromModel(&row), true, nil
}

// CreatePendingUpload inserts a new pending upload session.
func (r *Repository) CreatePendingUpload(ctx context.Context, rec *bizupload.Record) (bizupload.Record, error) {
	row, err := r.q.InsertUpload(ctx, insertUploadParams(rec))
	if err != nil {
		return bizupload.Record{}, fmt.Errorf("insert pending upload %q: %w", rec.ID, err)
	}
	return uploadFromModel(&row), nil
}

// CompleteInstantUpload writes both the completed upload and resource in one repository transaction.
func (r *Repository) CompleteInstantUpload(ctx context.Context, rec *bizupload.Record, res *contract.Resource) (contract.Resource, error) {
	var saved contract.Resource
	err := r.store.InTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		q := r.q.WithTx(tx)
		if _, err := q.InsertUpload(ctx, insertUploadParams(rec)); err != nil {
			return fmt.Errorf("insert instant upload %q: %w", rec.ID, err)
		}
		var err error
		saved, err = insertOrReadResource(ctx, q, res)
		return err
	})
	if err != nil {
		return contract.Resource{}, fmt.Errorf("complete instant upload tx: %w", err)
	}
	return saved, nil
}

// CompleteUploadAtomically marks uploadID completed and publishes res in one repository transaction.
func (r *Repository) CompleteUploadAtomically(ctx context.Context, uploadID string, meta json.RawMessage, res *contract.Resource) (contract.Resource, error) {
	var saved contract.Resource
	err := r.store.InTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		q := r.q.WithTx(tx)
		affected, err := q.MarkUploadCompleted(ctx, MarkUploadCompletedParams{
			ID:   uploadID,
			Meta: nullableJSON(meta),
		})
		if err != nil {
			return fmt.Errorf("mark upload %q completed: %w", uploadID, err)
		}
		if affected == 0 {
			existing, err := q.GetUpload(ctx, uploadID)
			if err != nil {
				return fmt.Errorf("re-read upload %q: %w", uploadID, err)
			}
			if existing.Status == string(contract.UploadAborted) {
				return contract.ErrUploadAborted
			}
		}
		saved, err = insertOrReadResource(ctx, q, res)
		return err
	})
	if err != nil {
		return contract.Resource{}, fmt.Errorf("complete upload tx: %w", err)
	}
	return saved, nil
}

// MarkUploadAborted transitions a pending upload to aborted.
func (r *Repository) MarkUploadAborted(ctx context.Context, uploadID string) (bool, error) {
	affected, err := r.q.MarkUploadAborted(ctx, uploadID)
	if err != nil {
		return false, fmt.Errorf("mark upload %q aborted: %w", uploadID, err)
	}
	return affected > 0, nil
}

func insertOrReadResource(ctx context.Context, q *Queries, res *contract.Resource) (contract.Resource, error) {
	row, err := q.InsertResource(ctx, InsertResourceParams{
		ID:         res.ID,
		Namespace:  res.Namespace,
		Name:       res.Name,
		MimeType:   res.MimeType,
		Size:       res.Size,
		Sha256:     res.SHA256,
		ObjectKey:  res.ObjectKey,
		Visibility: string(res.Visibility),
		Meta:       nullableJSON(res.Meta),
		CreatedAt:  res.CreatedAt,
	})
	if err == nil {
		return resourceFromRow(row.ID, row.Namespace, row.Name, row.MimeType, row.Size, row.Sha256, row.ObjectKey, row.Visibility, row.Meta, row.CreatedAt), nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return contract.Resource{}, fmt.Errorf("insert resource %q: %w", res.ID, err)
	}
	existing, err := q.GetResource(ctx, res.ID)
	if err != nil {
		return contract.Resource{}, fmt.Errorf("read existing resource %q after conflict: %w", res.ID, err)
	}
	return resourceFromRow(existing.ID, existing.Namespace, existing.Name, existing.MimeType, existing.Size, existing.Sha256, existing.ObjectKey, existing.Visibility, existing.Meta, existing.CreatedAt), nil
}

func insertUploadParams(rec *bizupload.Record) InsertUploadParams {
	var partSize pgtype.Int8
	if rec.PartSize != nil {
		partSize = pgtype.Int8{Int64: *rec.PartSize, Valid: true}
	}
	return InsertUploadParams{
		ID:           rec.ID,
		ResourceID:   rec.ResourceID,
		Namespace:    rec.Namespace,
		Name:         rec.Name,
		MimeType:     rec.MimeType,
		Size:         rec.Size,
		Sha256:       rec.SHA256,
		ObjectKey:    rec.ObjectKey,
		Visibility:   string(rec.Visibility),
		Meta:         nullableJSON(rec.Meta),
		Status:       string(rec.Status),
		MultipartRef: rec.MultipartRef,
		PartSize:     partSize,
		ExpiresAt:    rec.ExpiresAt,
		CreatedAt:    rec.CreatedAt,
	}
}

func uploadFromModel(row *ResourceUpload) bizupload.Record {
	var partSize *int64
	if row.PartSize.Valid {
		v := row.PartSize.Int64
		partSize = &v
	}
	return bizupload.Record{
		ID:           row.ID,
		ResourceID:   row.ResourceID,
		Namespace:    row.Namespace,
		Name:         row.Name,
		MimeType:     row.MimeType,
		Size:         row.Size,
		SHA256:       row.Sha256,
		ObjectKey:    row.ObjectKey,
		Visibility:   contract.Visibility(row.Visibility),
		Meta:         cloneMeta(row.Meta),
		Status:       contract.UploadStatus(row.Status),
		MultipartRef: row.MultipartRef,
		PartSize:     partSize,
		ExpiresAt:    row.ExpiresAt.UTC(),
		CreatedAt:    row.CreatedAt.UTC(),
	}
}

func resourceFromRow(id, namespace, name, mimeType string, size int64, digest, objectKey, visibility string, meta []byte, createdAt time.Time) contract.Resource {
	return contract.Resource{
		ID:         id,
		Namespace:  namespace,
		Name:       name,
		MimeType:   mimeType,
		Size:       size,
		SHA256:     digest,
		ObjectKey:  objectKey,
		Visibility: contract.Visibility(visibility),
		Meta:       cloneMeta(meta),
		CreatedAt:  createdAt.UTC(),
	}
}

func nullableJSON(raw json.RawMessage) []byte {
	if len(raw) == 0 {
		return nil
	}
	return []byte(raw)
}

func cloneMeta(b []byte) json.RawMessage {
	if len(b) == 0 {
		return nil
	}
	cp := make([]byte, len(b))
	copy(cp, b)
	return json.RawMessage(cp)
}
