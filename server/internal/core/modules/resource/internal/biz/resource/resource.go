// Package resource implements business rules for finalized resources and direct backend writes.
package resource

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"regexp"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/resource/contract"
)

const (
	// DefaultAccessURLTTL is how long private presigned download URLs stay valid.
	DefaultAccessURLTTL = 15 * time.Minute
	// DefaultMaxPutSize caps direct backend Put calls when Config.MaxPutSize is zero.
	DefaultMaxPutSize = 5 * 1024 * 1024 * 1024 // 5 GiB
	// MaxBatchGetSize caps resource IDs per BatchGetResources call.
	MaxBatchGetSize = 100
	maxNameBytes    = 255
)

var (
	namespacePattern = regexp.MustCompile(`^[a-z0-9][a-z0-9/_-]{0,63}$`)
	sha256Pattern    = regexp.MustCompile(`^[0-9a-f]{64}$`)
)

// Store persists and queries finalized resource records.
type Store interface {
	GetResource(ctx context.Context, id string) (contract.Resource, bool, error)
	BatchGetResources(ctx context.Context, ids []string) ([]contract.Resource, error)
	FindResourceByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error)
	InsertResource(ctx context.Context, r *contract.Resource) (contract.Resource, error)
	SoftDeleteResource(ctx context.Context, id string, deletedAt time.Time) error
}

// Blob stores and signs access URLs for finalized resource objects.
type Blob interface {
	Put(ctx context.Context, vis contract.Visibility, key, contentType string, size int64, body io.Reader) error
	PresignGet(ctx context.Context, key, filename string, ttl time.Duration) (contract.PresignedRequest, error)
	PublicURL(key string) string
}

// IDGen creates globally unique identifiers.
type IDGen interface {
	NewID() (string, error)
}

// Clock returns the current time.
type Clock interface {
	Now() time.Time
}

// Config tunes Manager behavior.
type Config struct {
	AccessURLTTL time.Duration
	MaxPutSize   int64
}

// Manager implements finalized resource operations.
type Manager struct {
	store Store
	blob  Blob
	idgen IDGen
	clock Clock
	cfg   Config
}

// New constructs a Manager with safe defaults.
func New(store Store, blob Blob, idgen IDGen, clock Clock, cfg Config) *Manager {
	if cfg.AccessURLTTL <= 0 {
		cfg.AccessURLTTL = DefaultAccessURLTTL
	}
	if cfg.MaxPutSize <= 0 {
		cfg.MaxPutSize = DefaultMaxPutSize
	}
	return &Manager{store: store, blob: blob, idgen: idgen, clock: clock, cfg: cfg}
}

// GetResource returns a finalized resource together with its resolved access URL.
func (m *Manager) GetResource(ctx context.Context, resourceID string) (contract.ResourceWithAccess, error) {
	if strings.TrimSpace(resourceID) == "" {
		return contract.ResourceWithAccess{}, fmt.Errorf("validate resource_id: %w", contract.ErrInvalidArgument)
	}
	r, ok, err := m.store.GetResource(ctx, resourceID)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("get resource %q: %w", resourceID, err)
	}
	if !ok {
		return contract.ResourceWithAccess{}, fmt.Errorf("resource %q: %w", resourceID, contract.ErrResourceNotFound)
	}
	return m.AttachAccess(ctx, &r)
}

// BatchGetResources returns finalized resources and access URLs for the requested IDs.
func (m *Manager) BatchGetResources(ctx context.Context, resourceIDs []string) ([]contract.ResourceWithAccess, error) {
	if len(resourceIDs) > MaxBatchGetSize {
		return nil, fmt.Errorf("batch get exceeds %d ids: %w", MaxBatchGetSize, contract.ErrInvalidArgument)
	}
	if len(resourceIDs) == 0 {
		return []contract.ResourceWithAccess{}, nil
	}
	rows, err := m.store.BatchGetResources(ctx, resourceIDs)
	if err != nil {
		return nil, fmt.Errorf("batch get resources: %w", err)
	}
	out := make([]contract.ResourceWithAccess, 0, len(rows))
	for i := range rows {
		item, err := m.AttachAccess(ctx, &rows[i])
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}

// DeleteResource soft-deletes a resource idempotently.
func (m *Manager) DeleteResource(ctx context.Context, resourceID string) error {
	if strings.TrimSpace(resourceID) == "" {
		return fmt.Errorf("validate resource_id: %w", contract.ErrInvalidArgument)
	}
	if err := m.store.SoftDeleteResource(ctx, resourceID, m.clock.Now().UTC()); err != nil {
		return fmt.Errorf("soft delete resource %q: %w", resourceID, err)
	}
	return nil
}

// Put streams content directly into object storage (with content deduplication) and persists a resource.
func (m *Manager) Put(ctx context.Context, in *contract.PutInput) (contract.ResourceWithAccess, error) {
	if in == nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("validate put input: %w", contract.ErrInvalidArgument)
	}
	vis, err := NormalizeVisibility(in.Visibility)
	if err != nil {
		return contract.ResourceWithAccess{}, err
	}
	if err := ValidateCommonFields(in.Namespace, in.Name, in.MimeType, in.Meta); err != nil {
		return contract.ResourceWithAccess{}, err
	}
	if in.Body == nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("validate body: %w", contract.ErrInvalidArgument)
	}
	payload, digest, err := readAndHash(in.Body, m.cfg.MaxPutSize, in.Size)
	if err != nil {
		return contract.ResourceWithAccess{}, err
	}
	return m.persistPut(ctx, in, vis, payload, digest)
}

// GetRaw returns a finalized resource without generating an access URL.
func (m *Manager) GetRaw(ctx context.Context, id string) (contract.Resource, bool, error) {
	r, ok, err := m.store.GetResource(ctx, id)
	if err != nil {
		return contract.Resource{}, false, fmt.Errorf("get resource %q: %w", id, err)
	}
	return r, ok, nil
}

// FindByDigest looks up an existing non-deleted resource for content deduplication.
func (m *Manager) FindByDigest(ctx context.Context, namespace string, vis contract.Visibility, digest string) (contract.Resource, bool, error) {
	r, ok, err := m.store.FindResourceByDigest(ctx, namespace, vis, digest)
	if err != nil {
		return contract.Resource{}, false, fmt.Errorf("find resource by digest: %w", err)
	}
	return r, ok, nil
}

// AttachAccess resolves the public or presigned private access URL for r.
func (m *Manager) AttachAccess(ctx context.Context, r *contract.Resource) (contract.ResourceWithAccess, error) {
	if r.Visibility == contract.VisibilityPublic {
		return contract.ResourceWithAccess{
			Resource:  *r,
			AccessURL: m.blob.PublicURL(r.ObjectKey),
		}, nil
	}
	signed, err := m.blob.PresignGet(ctx, r.ObjectKey, r.Name, m.cfg.AccessURLTTL)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("presign get resource %q: %w", r.ID, err)
	}
	exp := signed.ExpiresAt
	return contract.ResourceWithAccess{
		Resource:           *r,
		AccessURL:          signed.URL,
		AccessURLExpiresAt: &exp,
	}, nil
}

// ObjectKey builds the canonical content-addressed object key under namespace.
func ObjectKey(namespace, digest string) string {
	return namespace + "/" + digest[:2] + "/" + digest
}

// NormalizeVisibility defaults empty visibility to private and rejects unknown values.
func NormalizeVisibility(v contract.Visibility) (contract.Visibility, error) {
	if v == "" {
		return contract.VisibilityPrivate, nil
	}
	if v != contract.VisibilityPrivate && v != contract.VisibilityPublic {
		return "", fmt.Errorf("validate visibility %q: %w", v, contract.ErrInvalidArgument)
	}
	return v, nil
}

// ValidateCommonFields validates namespace, name, mime_type and optional JSON object metadata.
func ValidateCommonFields(namespace, name, mimeType string, meta json.RawMessage) error {
	if !namespacePattern.MatchString(namespace) || strings.Contains(namespace, "..") || strings.HasSuffix(namespace, "/") || strings.Contains(namespace, "//") {
		return fmt.Errorf("validate namespace %q: %w", namespace, contract.ErrInvalidArgument)
	}
	trimmed := strings.TrimSpace(name)
	if trimmed == "" || len(trimmed) > maxNameBytes || strings.ContainsAny(trimmed, "/\\\x00") {
		return fmt.Errorf("validate name: %w", contract.ErrInvalidArgument)
	}
	if mediaType, _, err := mime.ParseMediaType(mimeType); err != nil || !strings.Contains(mediaType, "/") {
		return fmt.Errorf("validate mime_type %q: %w", mimeType, contract.ErrInvalidArgument)
	}
	return ValidateMeta(meta)
}

// ValidateSHA256 verifies a 64-character lowercase hex SHA-256 digest.
func ValidateSHA256(digest string) error {
	if !sha256Pattern.MatchString(digest) {
		return fmt.Errorf("validate sha256: %w", contract.ErrInvalidArgument)
	}
	return nil
}

// ValidateMeta ensures optional metadata is a valid JSON object.
func ValidateMeta(meta json.RawMessage) error {
	trimmed := bytes.TrimSpace(meta)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil
	}
	if trimmed[0] != '{' || !json.Valid(trimmed) {
		return fmt.Errorf("validate meta json object: %w", contract.ErrInvalidArgument)
	}
	return nil
}

func (m *Manager) persistPut(ctx context.Context, in *contract.PutInput, vis contract.Visibility, payload []byte, digest string) (contract.ResourceWithAccess, error) {
	resourceID := in.ResourceID
	if resourceID == "" {
		var err error
		resourceID, err = m.idgen.NewID()
		if err != nil {
			return contract.ResourceWithAccess{}, fmt.Errorf("generate resource id: %w", err)
		}
	}
	objectKey := ObjectKey(in.Namespace, digest)
	existing, found, err := m.store.FindResourceByDigest(ctx, in.Namespace, vis, digest)
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("check resource deduplication: %w", err)
	}
	if found {
		objectKey = existing.ObjectKey
	} else if err := m.blob.Put(ctx, vis, objectKey, in.MimeType, int64(len(payload)), bytes.NewReader(payload)); err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("write object %q: %w", objectKey, err)
	}
	saved, err := m.store.InsertResource(ctx, &contract.Resource{
		ID:         resourceID,
		Namespace:  in.Namespace,
		Name:       strings.TrimSpace(in.Name),
		MimeType:   in.MimeType,
		Size:       int64(len(payload)),
		SHA256:     digest,
		ObjectKey:  objectKey,
		Visibility: vis,
		Meta:       normalizeMeta(in.Meta),
		CreatedAt:  m.clock.Now().UTC(),
	})
	if err != nil {
		return contract.ResourceWithAccess{}, fmt.Errorf("insert resource: %w", err)
	}
	return m.AttachAccess(ctx, &saved)
}

func readAndHash(body io.Reader, maxSize, declaredSize int64) ([]byte, string, error) {
	limited := io.LimitReader(body, maxSize+1)
	payload, err := io.ReadAll(limited)
	if err != nil {
		return nil, "", fmt.Errorf("read resource body: %w", err)
	}
	if int64(len(payload)) > maxSize {
		return nil, "", fmt.Errorf("resource exceeds max size %d: %w", maxSize, contract.ErrInvalidArgument)
	}
	if declaredSize > 0 && int64(len(payload)) != declaredSize {
		return nil, "", fmt.Errorf("declared size %d != actual %d: %w", declaredSize, len(payload), contract.ErrUploadSizeMismatch)
	}
	sum := sha256.Sum256(payload)
	return payload, hex.EncodeToString(sum[:]), nil
}

func normalizeMeta(meta json.RawMessage) json.RawMessage {
	trimmed := bytes.TrimSpace(meta)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return nil
	}
	return trimmed
}
