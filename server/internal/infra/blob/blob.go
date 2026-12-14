// Package blob defines object storage operations across private and public buckets.
package blob

import (
	"context"
	"errors"
	"io"
	"time"
)

// ErrNotFound reports that an object or multipart upload does not exist in object storage.
var ErrNotFound = errors.New("blob object not found")

// Visibility selects whether an object lives in the private or public bucket.
type Visibility string

// Visibility values.
const (
	VisibilityPrivate Visibility = "private"
	VisibilityPublic  Visibility = "public"
)

// Valid reports whether v is a supported visibility.
func (v Visibility) Valid() bool {
	return v == VisibilityPrivate || v == VisibilityPublic
}

// Config configures the Tencent Cloud COS private and public buckets.
type Config struct {
	Region        string
	SecretID      string
	SecretKey     string
	PrivateBucket string
	PublicBucket  string
	PublicBaseURL string
}

// PresignedRequest is a pre-signed HTTP request for direct client access to object storage.
type PresignedRequest struct {
	URL       string
	Headers   map[string]string
	ExpiresAt time.Time
}

// ObjectMeta describes an object stored in object storage.
type ObjectMeta struct {
	Size        int64
	ContentType string
	ETag        string
}

// PartInfo describes one uploaded part of a multipart upload.
type PartInfo struct {
	PartNumber int
	ETag       string
	Size       int64
}

// Service abstracts object storage access for both single-request and resumable multipart uploads.
// Implementations must be safe for concurrent use and must not be called inside database transactions.
type Service interface {
	PresignPut(ctx context.Context, vis Visibility, key, contentType string, size int64, ttl time.Duration) (PresignedRequest, error)
	Put(ctx context.Context, vis Visibility, key, contentType string, size int64, body io.Reader) error

	InitiateMultipart(ctx context.Context, vis Visibility, key, contentType string) (string, error)
	PresignUploadPart(ctx context.Context, vis Visibility, key, uploadRef string, partNumber int, size int64, ttl time.Duration) (PresignedRequest, error)
	ListParts(ctx context.Context, vis Visibility, key, uploadRef string) ([]PartInfo, error)
	CompleteMultipart(ctx context.Context, vis Visibility, key, uploadRef string, parts []PartInfo) error
	AbortMultipart(ctx context.Context, vis Visibility, key, uploadRef string) error

	Head(ctx context.Context, vis Visibility, key string) (ObjectMeta, error)
	PresignGet(ctx context.Context, key, filename string, ttl time.Duration) (PresignedRequest, error)
	PublicURL(key string) string
	Delete(ctx context.Context, vis Visibility, key string) error
}
