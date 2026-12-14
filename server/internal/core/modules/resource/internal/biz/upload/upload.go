// Package upload implements the direct and resumable multipart upload state machine.
package upload

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
	bizresource "github.com/chovy-ai/batonai/server/internal/core/modules/resource/internal/biz/resource"
)

const (
	// DefaultSingleThreshold switches uploads larger than 5 MiB to COS multipart upload.
	DefaultSingleThreshold int64 = 5 * 1024 * 1024
	// DefaultPartSize is the default multipart chunk size (5 MiB).
	DefaultPartSize int64 = 5 * 1024 * 1024
	// MinPartSize is the Tencent Cloud COS minimum part size (1 MiB, except final part).
	MinPartSize int64 = 1 * 1024 * 1024
	// MaxPartSize is the Tencent Cloud COS maximum part size (5 GiB).
	MaxPartSize int64 = 5 * 1024 * 1024 * 1024
	// MaxPartCount is the Tencent Cloud COS maximum number of parts per upload.
	MaxPartCount int64 = 10000
	// DefaultMaxUploadSize caps single-file upload size (5 GiB).
	DefaultMaxUploadSize int64 = 5 * 1024 * 1024 * 1024
	// DefaultSingleTTL is the session and presigned URL TTL for single-request PUT uploads.
	DefaultSingleTTL = 15 * time.Minute
	// DefaultMultipartTTL is the resumable session TTL for multipart uploads.
	DefaultMultipartTTL = 24 * time.Hour
	// DefaultPartSignTTL is the presigned URL TTL for each individual part PUT.
	DefaultPartSignTTL = 15 * time.Minute
	// MaxPartsPerSignRequest bounds how many parts SignUploadParts signs per request.
	MaxPartsPerSignRequest = 100
)

// ErrObjectNotFound reports a missing object or multipart upload in object storage.
var ErrObjectNotFound = errors.New("upload object not found in storage")

// Record is the persisted state of one upload session.
type Record struct {
	ID           string
	ResourceID   string
	Namespace    string
	Name         string
	MimeType     string
	Size         int64
	SHA256       string
	ObjectKey    string
	Visibility   contract.Visibility
	Meta         json.RawMessage
	Status       contract.UploadStatus
	MultipartRef *string
	PartSize     *int64
	ExpiresAt    time.Time
	CreatedAt    time.Time
}

// ObjectMeta is the verified object metadata from object storage.
type ObjectMeta struct {
	Size        int64
	ContentType string
	ETag        string
}

// PartInfo describes one uploaded part returned by object storage.
type PartInfo struct {
	PartNumber int32
	ETag       string
	Size       int64
}

// Store persists and transitions upload records.
type Store interface {
	GetUpload(ctx context.Context, id string) (Record, bool, error)
	GetUploadByResourceID(ctx context.Context, resourceID string) (Record, bool, error)
	FindPendingUploadByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string, now time.Time) (Record, bool, error)
	CreatePendingUpload(ctx context.Context, rec *Record) (Record, error)
	CompleteInstantUpload(ctx context.Context, rec *Record, res *contract.Resource) (contract.Resource, error)
	CompleteUploadAtomically(ctx context.Context, uploadID string, meta json.RawMessage, res *contract.Resource) (contract.Resource, error)
	MarkUploadAborted(ctx context.Context, uploadID string) (bool, error)
}

// Blob performs object storage calls needed by direct and multipart uploads.
type Blob interface {
	PresignPut(ctx context.Context, vis contract.Visibility, key, contentType string, size int64, ttl time.Duration) (contract.PresignedRequest, error)
	InitiateMultipart(ctx context.Context, vis contract.Visibility, key, contentType string) (string, error)
	PresignUploadPart(ctx context.Context, vis contract.Visibility, key, uploadRef string, partNumber int32, size int64, ttl time.Duration) (contract.PresignedRequest, error)
	ListParts(ctx context.Context, vis contract.Visibility, key, uploadRef string) ([]PartInfo, error)
	CompleteMultipart(ctx context.Context, vis contract.Visibility, key, uploadRef string, parts []PartInfo) error
	AbortMultipart(ctx context.Context, vis contract.Visibility, key, uploadRef string) error
	Head(ctx context.Context, vis contract.Visibility, key string) (ObjectMeta, error)
}

// ResourceReader resolves existing finalized resources and attaches access URLs.
type ResourceReader interface {
	GetRaw(ctx context.Context, id string) (contract.Resource, bool, error)
	FindByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error)
	AttachAccess(ctx context.Context, r *contract.Resource) (contract.ResourceWithAccess, error)
}

// Config tunes upload thresholds and TTLs.
type Config struct {
	SingleThreshold int64
	DefaultPartSize int64
	MaxUploadSize   int64
	SingleTTL       time.Duration
	MultipartTTL    time.Duration
	PartSignTTL     time.Duration
}

// Manager implements the upload session lifecycle.
type Manager struct {
	store     Store
	blob      Blob
	resources ResourceReader
	idgen     bizresource.IDGen
	clock     bizresource.Clock
	cfg       Config
}

// New constructs an upload Manager with safe defaults.
func New(store Store, blob Blob, resources ResourceReader, idgen bizresource.IDGen, clock bizresource.Clock, cfg Config) *Manager {
	if cfg.SingleThreshold <= 0 {
		cfg.SingleThreshold = DefaultSingleThreshold
	}
	if cfg.DefaultPartSize <= 0 {
		cfg.DefaultPartSize = DefaultPartSize
	}
	if cfg.MaxUploadSize <= 0 {
		cfg.MaxUploadSize = DefaultMaxUploadSize
	}
	if cfg.SingleTTL <= 0 {
		cfg.SingleTTL = DefaultSingleTTL
	}
	if cfg.MultipartTTL <= 0 {
		cfg.MultipartTTL = DefaultMultipartTTL
	}
	if cfg.PartSignTTL <= 0 {
		cfg.PartSignTTL = DefaultPartSignTTL
	}
	return &Manager{store: store, blob: blob, resources: resources, idgen: idgen, clock: clock, cfg: cfg}
}

// CreateUpload starts an upload, instant-completes on digest hit, or resumes an active upload.
func (m *Manager) CreateUpload(ctx context.Context, in *contract.CreateUploadInput) (contract.CreateUploadResult, error) {
	if in == nil {
		return contract.CreateUploadResult{}, fmt.Errorf("validate create upload input: %w", contract.ErrInvalidArgument)
	}
	vis, err := m.validateCreateInput(in)
	if err != nil {
		return contract.CreateUploadResult{}, err
	}
	if in.ResourceID != "" {
		if res, ok, err := m.tryIdempotentResourceID(ctx, in.ResourceID); err != nil || ok {
			return res, err
		}
	}
	if existing, ok, err := m.resources.FindByDigest(ctx, in.Namespace, vis, in.SHA256); err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("check deduplication: %w", err)
	} else if ok {
		return m.completeInstant(ctx, in, vis, existing.ObjectKey)
	}
	now := m.clock.Now().UTC()
	if pending, ok, err := m.store.FindPendingUploadByDigest(ctx, in.Namespace, vis, in.SHA256, now); err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("find pending upload: %w", err)
	} else if ok && pending.Size == in.Size {
		return m.resumePending(ctx, &pending)
	}
	return m.createNewUpload(ctx, in, vis, now)
}

// GetUpload returns the upload record and, for multipart sessions, the parts already uploaded to COS.
func (m *Manager) GetUpload(ctx context.Context, uploadID string) (contract.GetUploadResult, error) {
	rec, err := m.requireUpload(ctx, uploadID)
	if err != nil {
		return contract.GetUploadResult{}, err
	}
	out := contract.GetUploadResult{Upload: toContractUpload(&rec)}
	if rec.Status == contract.UploadPending && rec.MultipartRef != nil {
		parts, err := m.listUploadedParts(ctx, &rec)
		if err != nil {
			return contract.GetUploadResult{}, err
		}
		out.UploadedParts = parts
	}
	return out, nil
}

// SignUploadParts signs presigned PUT URLs for the requested part numbers of a multipart upload.
func (m *Manager) SignUploadParts(ctx context.Context, in contract.SignUploadPartsInput) ([]contract.SignedPart, error) {
	rec, err := m.requireActivePending(ctx, in.UploadID)
	if err != nil {
		return nil, err
	}
	if rec.MultipartRef == nil || rec.PartSize == nil {
		return nil, fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadNotMultipart)
	}
	totalParts := totalPartCount(rec.Size, *rec.PartSize)
	partNumbers, err := normalizePartNumbers(in.PartNumbers, totalParts)
	if err != nil {
		return nil, err
	}
	out := make([]contract.SignedPart, 0, len(partNumbers))
	for _, num := range partNumbers {
		pSize := expectedPartSize(rec.Size, *rec.PartSize, num, totalParts)
		signed, err := m.blob.PresignUploadPart(ctx, rec.Visibility, rec.ObjectKey, *rec.MultipartRef, num, pSize, m.cfg.PartSignTTL)
		if err != nil {
			return nil, fmt.Errorf("sign part %d for upload %q: %w", num, rec.ID, err)
		}
		out = append(out, contract.SignedPart{PartNumber: num, Size: pSize, Put: signed})
	}
	return out, nil
}

// CompleteUpload verifies the stored object (or completes COS multipart merge) and publishes the resource.
func (m *Manager) CompleteUpload(ctx context.Context, in contract.CompleteUploadInput) (contract.ResourceWithAccess, error) {
	if err := bizresource.ValidateMeta(in.Meta); err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("validate completion meta: %w", err)
	}
	rec, err := m.requireUpload(ctx, in.UploadID)
	if err != nil {
		return contract.ResourceWithAccess{}, err
	}
	if rec.Status == contract.UploadCompleted {
		return m.readCompletedResource(ctx, rec.ResourceID)
	}
	if err := m.checkPendingUsable(&rec); err != nil {
		return contract.ResourceWithAccess{}, err
	}
	if rec.MultipartRef != nil {
		if err := m.verifyAndMergeMultipart(ctx, &rec); err != nil {
			return contract.ResourceWithAccess{}, err
		}
	} else if err := m.verifySingleObject(ctx, &rec); err != nil {
		return contract.ResourceWithAccess{}, err
	}
	finalMeta := mergeMeta(rec.Meta, in.Meta)
	saved, err := m.store.CompleteUploadAtomically(ctx, rec.ID, finalMeta, &contract.Resource{
		ID:         rec.ResourceID,
		Namespace:  rec.Namespace,
		Name:       rec.Name,
		MimeType:   rec.MimeType,
		Size:       rec.Size,
		SHA256:     rec.SHA256,
		ObjectKey:  rec.ObjectKey,
		Visibility: rec.Visibility,
		Meta:       finalMeta,
		CreatedAt:  m.clock.Now().UTC(),
	})
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("complete upload %q: %w", rec.ID, err)
	}
	withAccess, err := m.resources.AttachAccess(ctx, &saved)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("attach access url for %q: %w", saved.ID, err)
	}
	return withAccess, nil
}

// AbortUpload cancels a pending upload session and discards any uploaded multipart fragments.
func (m *Manager) AbortUpload(ctx context.Context, uploadID string) error {
	rec, err := m.requireUpload(ctx, uploadID)
	if err != nil {
		return err
	}
	if rec.Status == contract.UploadAborted {
		return nil
	}
	if rec.Status == contract.UploadCompleted {
		return fmt.Errorf("abort completed upload %q: %w", rec.ID, contract.ErrInvalidArgument)
	}
	if rec.MultipartRef != nil {
		if err := m.blob.AbortMultipart(ctx, rec.Visibility, rec.ObjectKey, *rec.MultipartRef); err != nil {
			return fmt.Errorf("abort cos multipart upload %q: %w", rec.ID, err)
		}
	}
	if _, err := m.store.MarkUploadAborted(ctx, rec.ID); err != nil {
		return fmt.Errorf("mark upload %q aborted: %w", rec.ID, err)
	}
	return nil
}

func (m *Manager) validateCreateInput(in *contract.CreateUploadInput) (contract.Visibility, error) {
	vis, err := bizresource.NormalizeVisibility(in.Visibility)
	if err != nil {
		return "", fmt.Errorf("normalize visibility: %w", err)
	}
	if err := bizresource.ValidateCommonFields(in.Namespace, in.Name, in.MimeType, in.Meta); err != nil {
		return "", fmt.Errorf("validate upload fields: %w", err)
	}
	if err := bizresource.ValidateSHA256(in.SHA256); err != nil {
		return "", fmt.Errorf("validate upload digest: %w", err)
	}
	if in.Size <= 0 || in.Size > m.cfg.MaxUploadSize {
		return "", fmt.Errorf("validate size %d: %w", in.Size, contract.ErrInvalidArgument)
	}
	if in.PartSize < 0 || (in.PartSize > 0 && (in.PartSize < MinPartSize || in.PartSize > MaxPartSize)) {
		return "", fmt.Errorf("validate part_size %d: %w", in.PartSize, contract.ErrInvalidArgument)
	}
	return vis, nil
}

func (m *Manager) tryIdempotentResourceID(ctx context.Context, resourceID string) (contract.CreateUploadResult, bool, error) {
	existing, ok, err := m.store.GetUploadByResourceID(ctx, resourceID)
	if err != nil {
		return contract.CreateUploadResult{}, false, fmt.Errorf("lookup upload by resource_id: %w", err)
	}
	if !ok {
		return contract.CreateUploadResult{}, false, nil
	}
	if existing.Status == contract.UploadCompleted {
		res, err := m.readCompletedResource(ctx, existing.ResourceID)
		if err != nil {
			return contract.CreateUploadResult{}, false, err
		}
		return contract.CreateUploadResult{
			Upload:   toContractUpload(&existing),
			Instant:  true,
			Resource: &res,
		}, true, nil
	}
	if existing.Status == contract.UploadPending && existing.ExpiresAt.After(m.clock.Now().UTC()) {
		res, err := m.resumePending(ctx, &existing)
		return res, err == nil, err
	}
	return contract.CreateUploadResult{}, false, fmt.Errorf("resource_id %q already bound to non-active upload: %w", resourceID, contract.ErrInvalidArgument)
}

func (m *Manager) completeInstant(ctx context.Context, in *contract.CreateUploadInput, vis contract.Visibility, objectKey string) (contract.CreateUploadResult, error) {
	uploadID, resourceID, err := m.allocateIDs(in.ResourceID)
	if err != nil {
		return contract.CreateUploadResult{}, err
	}
	now := m.clock.Now().UTC()
	meta := cleanMeta(in.Meta)
	rec := Record{
		ID:         uploadID,
		ResourceID: resourceID,
		Namespace:  in.Namespace,
		Name:       strings.TrimSpace(in.Name),
		MimeType:   in.MimeType,
		Size:       in.Size,
		SHA256:     in.SHA256,
		ObjectKey:  objectKey,
		Visibility: vis,
		Meta:       meta,
		Status:     contract.UploadCompleted,
		ExpiresAt:  now,
		CreatedAt:  now,
	}
	saved, err := m.store.CompleteInstantUpload(ctx, &rec, &contract.Resource{
		ID:         resourceID,
		Namespace:  rec.Namespace,
		Name:       rec.Name,
		MimeType:   rec.MimeType,
		Size:       rec.Size,
		SHA256:     rec.SHA256,
		ObjectKey:  rec.ObjectKey,
		Visibility: rec.Visibility,
		Meta:       meta,
		CreatedAt:  now,
	})
	if err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("complete instant upload: %w", err)
	}
	withAccess, err := m.resources.AttachAccess(ctx, &saved)
	if err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("attach access url for instant resource %q: %w", saved.ID, err)
	}
	return contract.CreateUploadResult{
		Upload:   toContractUpload(&rec),
		Instant:  true,
		Resource: &withAccess,
	}, nil
}

func (m *Manager) resumePending(ctx context.Context, rec *Record) (contract.CreateUploadResult, error) {
	out := contract.CreateUploadResult{
		Upload:  toContractUpload(rec),
		Resumed: true,
	}
	if rec.MultipartRef == nil {
		ttl := time.Until(rec.ExpiresAt)
		if ttl <= 0 || ttl > m.cfg.SingleTTL {
			ttl = m.cfg.SingleTTL
		}
		signed, err := m.blob.PresignPut(ctx, rec.Visibility, rec.ObjectKey, rec.MimeType, rec.Size, ttl)
		if err != nil {
			return contract.CreateUploadResult{}, fmt.Errorf("resign single put for %q: %w", rec.ID, err)
		}
		out.Put = &signed
	}
	return out, nil
}

func (m *Manager) createNewUpload(ctx context.Context, in *contract.CreateUploadInput, vis contract.Visibility, now time.Time) (contract.CreateUploadResult, error) {
	uploadID, resourceID, err := m.allocateIDs(in.ResourceID)
	if err != nil {
		return contract.CreateUploadResult{}, err
	}
	objectKey := bizresource.ObjectKey(in.Namespace, in.SHA256)
	useMultipart := in.Size > m.cfg.SingleThreshold || in.PartSize > 0
	rec := Record{
		ID:         uploadID,
		ResourceID: resourceID,
		Namespace:  in.Namespace,
		Name:       strings.TrimSpace(in.Name),
		MimeType:   in.MimeType,
		Size:       in.Size,
		SHA256:     in.SHA256,
		ObjectKey:  objectKey,
		Visibility: vis,
		Meta:       cleanMeta(in.Meta),
		Status:     contract.UploadPending,
		CreatedAt:  now,
	}
	if useMultipart {
		return m.createMultipartUpload(ctx, &rec, in.PartSize, now)
	}
	return m.createSingleUpload(ctx, &rec, now)
}

func (m *Manager) createSingleUpload(ctx context.Context, rec *Record, now time.Time) (contract.CreateUploadResult, error) {
	rec.ExpiresAt = now.Add(m.cfg.SingleTTL)
	saved, err := m.store.CreatePendingUpload(ctx, rec)
	if err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("create pending single upload: %w", err)
	}
	signed, err := m.blob.PresignPut(ctx, saved.Visibility, saved.ObjectKey, saved.MimeType, saved.Size, m.cfg.SingleTTL)
	if err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("presign single put: %w", err)
	}
	return contract.CreateUploadResult{
		Upload: toContractUpload(&saved),
		Put:    &signed,
	}, nil
}

func (m *Manager) createMultipartUpload(ctx context.Context, rec *Record, requestedPartSize int64, now time.Time) (contract.CreateUploadResult, error) {
	partSize, err := computePartSize(rec.Size, requestedPartSize, m.cfg.DefaultPartSize)
	if err != nil {
		return contract.CreateUploadResult{}, err
	}
	ref, err := m.blob.InitiateMultipart(ctx, rec.Visibility, rec.ObjectKey, rec.MimeType)
	if err != nil {
		return contract.CreateUploadResult{}, fmt.Errorf("initiate multipart upload: %w", err)
	}
	rec.MultipartRef = &ref
	rec.PartSize = &partSize
	rec.ExpiresAt = now.Add(m.cfg.MultipartTTL)
	saved, err := m.store.CreatePendingUpload(ctx, rec)
	if err != nil {
		if abortErr := m.blob.AbortMultipart(ctx, rec.Visibility, rec.ObjectKey, ref); abortErr != nil {
			return contract.CreateUploadResult{}, fmt.Errorf("create pending multipart upload: %w (abort cleanup failed: %w)", err, abortErr)
		}
		return contract.CreateUploadResult{}, fmt.Errorf("create pending multipart upload: %w", err)
	}
	return contract.CreateUploadResult{Upload: toContractUpload(&saved)}, nil
}

func (m *Manager) verifySingleObject(ctx context.Context, rec *Record) error {
	meta, err := m.blob.Head(ctx, rec.Visibility, rec.ObjectKey)
	if err != nil {
		if errors.Is(err, ErrObjectNotFound) {
			return fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadObjectMissing)
		}
		return fmt.Errorf("head object for upload %q: %w", rec.ID, err)
	}
	if meta.Size != rec.Size {
		return fmt.Errorf("upload %q declared %d != stored %d: %w", rec.ID, rec.Size, meta.Size, contract.ErrUploadSizeMismatch)
	}
	return nil
}

func (m *Manager) verifyAndMergeMultipart(ctx context.Context, rec *Record) error {
	parts, err := m.blob.ListParts(ctx, rec.Visibility, rec.ObjectKey, *rec.MultipartRef)
	if err != nil {
		if errors.Is(err, ErrObjectNotFound) {
			return fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadObjectMissing)
		}
		return fmt.Errorf("list parts for upload %q: %w", rec.ID, err)
	}
	ordered, err := validateUploadedParts(parts, rec.Size, *rec.PartSize)
	if err != nil {
		return err
	}
	if err := m.blob.CompleteMultipart(ctx, rec.Visibility, rec.ObjectKey, *rec.MultipartRef, ordered); err != nil {
		if errors.Is(err, ErrObjectNotFound) {
			return fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadObjectMissing)
		}
		return fmt.Errorf("complete multipart upload %q: %w", rec.ID, err)
	}
	return nil
}

func (m *Manager) listUploadedParts(ctx context.Context, rec *Record) ([]contract.UploadedPart, error) {
	parts, err := m.blob.ListParts(ctx, rec.Visibility, rec.ObjectKey, *rec.MultipartRef)
	if err != nil {
		if errors.Is(err, ErrObjectNotFound) {
			return []contract.UploadedPart{}, nil
		}
		return nil, fmt.Errorf("list uploaded parts for %q: %w", rec.ID, err)
	}
	out := make([]contract.UploadedPart, 0, len(parts))
	for _, p := range parts {
		out = append(out, contract.UploadedPart{PartNumber: p.PartNumber, Size: p.Size})
	}
	slices.SortFunc(out, func(a, b contract.UploadedPart) int {
		return int(a.PartNumber - b.PartNumber)
	})
	return out, nil
}

func (m *Manager) requireUpload(ctx context.Context, uploadID string) (Record, error) {
	if strings.TrimSpace(uploadID) == "" {
		return Record{}, fmt.Errorf("validate upload_id: %w", contract.ErrInvalidArgument)
	}
	rec, ok, err := m.store.GetUpload(ctx, uploadID)
	if err != nil {
		return Record{}, fmt.Errorf("get upload %q: %w", uploadID, err)
	}
	if !ok {
		return Record{}, fmt.Errorf("upload %q: %w", uploadID, contract.ErrUploadNotFound)
	}
	return rec, nil
}

func (m *Manager) requireActivePending(ctx context.Context, uploadID string) (Record, error) {
	rec, err := m.requireUpload(ctx, uploadID)
	if err != nil {
		return Record{}, err
	}
	if err := m.checkPendingUsable(&rec); err != nil {
		return Record{}, err
	}
	return rec, nil
}

func (m *Manager) checkPendingUsable(rec *Record) error {
	switch rec.Status {
	case contract.UploadPending:
		if !rec.ExpiresAt.After(m.clock.Now().UTC()) {
			return fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadExpired)
		}
		return nil
	case contract.UploadAborted:
		return fmt.Errorf("upload %q: %w", rec.ID, contract.ErrUploadAborted)
	case contract.UploadCompleted:
		return fmt.Errorf("upload %q already completed: %w", rec.ID, contract.ErrInvalidArgument)
	default:
		return fmt.Errorf("upload %q invalid status %q: %w", rec.ID, rec.Status, contract.ErrInvalidArgument)
	}
}

func (m *Manager) readCompletedResource(ctx context.Context, resourceID string) (contract.ResourceWithAccess, error) {
	res, ok, err := m.resources.GetRaw(ctx, resourceID)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("get completed resource %q: %w", resourceID, err)
	}
	if !ok {
		return contract.ResourceWithAccess{}, fmt.Errorf("resource %q: %w", resourceID, contract.ErrResourceNotFound)
	}
	withAccess, err := m.resources.AttachAccess(ctx, &res)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("attach access url for %q: %w", resourceID, err)
	}
	return withAccess, nil
}

func (m *Manager) allocateIDs(requestedResourceID string) (string, string, error) {
	uploadID, err := m.idgen.NewID()
	if err != nil {
		return "", "", fmt.Errorf("generate upload id: %w", err)
	}
	resourceID := requestedResourceID
	if resourceID == "" {
		resourceID, err = m.idgen.NewID()
		if err != nil {
			return "", "", fmt.Errorf("generate resource id: %w", err)
		}
	}
	return uploadID, resourceID, nil
}

func computePartSize(totalSize, requested, defaultPart int64) (int64, error) {
	partSize := requested
	if partSize == 0 {
		partSize = defaultPart
	}
	if partSize < MinPartSize {
		partSize = MinPartSize
	}
	minRequired := (totalSize + MaxPartCount - 1) / MaxPartCount
	if partSize < minRequired {
		partSize = ((minRequired + MinPartSize - 1) / MinPartSize) * MinPartSize
	}
	if partSize > MaxPartSize {
		return 0, fmt.Errorf("part size %d exceeds COS maximum: %w", partSize, contract.ErrInvalidArgument)
	}
	return partSize, nil
}

func totalPartCount(totalSize, partSize int64) int32 {
	if totalSize <= 0 || partSize <= 0 {
		return 0
	}
	count := (totalSize + partSize - 1) / partSize
	if count < 0 {
		return 0
	}
	if count > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(count)
}

func expectedPartSize(totalSize, partSize int64, partNumber, totalParts int32) int64 {
	if partNumber < totalParts {
		return partSize
	}
	return totalSize - int64(totalParts-1)*partSize
}

func normalizePartNumbers(raw []int32, totalParts int32) ([]int32, error) {
	if len(raw) == 0 || len(raw) > MaxPartsPerSignRequest {
		return nil, fmt.Errorf("part_numbers count must be 1..%d: %w", MaxPartsPerSignRequest, contract.ErrInvalidArgument)
	}
	seen := make(map[int32]struct{}, len(raw))
	out := make([]int32, 0, len(raw))
	for _, n := range raw {
		if n < 1 || n > totalParts {
			return nil, fmt.Errorf("part_number %d out of range 1..%d: %w", n, totalParts, contract.ErrInvalidArgument)
		}
		if _, dup := seen[n]; dup {
			continue
		}
		seen[n] = struct{}{}
		out = append(out, n)
	}
	return out, nil
}

func validateUploadedParts(parts []PartInfo, totalSize, partSize int64) ([]PartInfo, error) {
	totalParts := totalPartCount(totalSize, partSize)
	if len(parts) != int(totalParts) {
		return nil, fmt.Errorf("have %d of %d parts: %w", len(parts), totalParts, contract.ErrUploadPartsIncomplete)
	}
	ordered := slices.Clone(parts)
	slices.SortFunc(ordered, func(a, b PartInfo) int {
		return int(a.PartNumber - b.PartNumber)
	})
	var sum int64
	for i, p := range ordered {
		if i >= math.MaxInt32 {
			return nil, fmt.Errorf("part index overflow: %w", contract.ErrUploadPartsIncomplete)
		}
		wantNum := int32(i + 1)
		if p.PartNumber != wantNum {
			return nil, fmt.Errorf("missing part %d: %w", wantNum, contract.ErrUploadPartsIncomplete)
		}
		wantSize := expectedPartSize(totalSize, partSize, wantNum, totalParts)
		if p.Size != wantSize {
			return nil, fmt.Errorf("part %d size %d != expected %d: %w", wantNum, p.Size, wantSize, contract.ErrUploadSizeMismatch)
		}
		sum += p.Size
	}
	if sum != totalSize {
		return nil, fmt.Errorf("total part size %d != declared %d: %w", sum, totalSize, contract.ErrUploadSizeMismatch)
	}
	return ordered, nil
}

func toContractUpload(rec *Record) contract.Upload {
	u := contract.Upload{
		ID:         rec.ID,
		ResourceID: rec.ResourceID,
		Namespace:  rec.Namespace,
		Name:       rec.Name,
		MimeType:   rec.MimeType,
		Size:       rec.Size,
		SHA256:     rec.SHA256,
		Visibility: rec.Visibility,
		Meta:       rec.Meta,
		Status:     rec.Status,
		ExpiresAt:  rec.ExpiresAt,
		CreatedAt:  rec.CreatedAt,
	}
	if rec.MultipartRef != nil && rec.PartSize != nil {
		u.Multipart = true
		u.PartSize = *rec.PartSize
		u.TotalParts = totalPartCount(rec.Size, *rec.PartSize)
	}
	return u
}

func cleanMeta(meta json.RawMessage) json.RawMessage {
	trimmed := bytes.TrimSpace(meta)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil
	}
	return trimmed
}

func mergeMeta(base, override json.RawMessage) json.RawMessage {
	if clean := cleanMeta(override); clean != nil {
		return clean
	}
	return cleanMeta(base)
}
