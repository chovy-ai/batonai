// Package contract manages foundational binary and media resources with direct and resumable uploads.
package contract

import (
	"context"
	"encoding/json"
	"io"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Business status codes in the 301 prefix.
var (
	// ErrResourceNotFound reports that a resource does not exist or has been soft-deleted.
	ErrResourceNotFound = errs.New(301001, "resource_not_found", "resource not found")
	// ErrUploadNotFound reports that an upload session does not exist.
	ErrUploadNotFound = errs.New(301002, "upload_not_found", "upload session not found")
	// ErrUploadExpired reports that an upload session has passed its expiration time.
	ErrUploadExpired = errs.New(301003, "upload_expired", "upload session expired")
	// ErrUploadAborted reports that an upload session was aborted.
	ErrUploadAborted = errs.New(301004, "upload_aborted", "upload session aborted")
	// ErrUploadObjectMissing reports that the object was not found in object storage during completion.
	ErrUploadObjectMissing = errs.New(301005, "upload_object_missing", "uploaded object missing in storage")
	// ErrUploadSizeMismatch reports that the stored object size does not match the declared upload size.
	ErrUploadSizeMismatch = errs.New(301006, "upload_size_mismatch", "uploaded object size mismatch")
	// ErrUploadPartsIncomplete reports that required multipart upload parts are missing or invalid.
	ErrUploadPartsIncomplete = errs.New(301007, "upload_parts_incomplete", "multipart upload parts incomplete")
	// ErrUploadNotMultipart reports that a multipart-only operation targeted a single-request upload.
	ErrUploadNotMultipart = errs.New(301008, "upload_not_multipart", "upload session is not multipart")
	// ErrInvalidArgument reports invalid input parameters for a resource or upload operation.
	ErrInvalidArgument = errs.New(301009, "resource_invalid_argument", "invalid resource argument")
)

// Visibility selects whether a resource is stored in the private or public bucket.
type Visibility string

// Supported Visibility values.
const (
	VisibilityPrivate Visibility = "private"
	VisibilityPublic  Visibility = "public"
)

// UploadStatus tracks the lifecycle of an upload session.
type UploadStatus string

// Supported UploadStatus values.
const (
	UploadPending   UploadStatus = "pending"
	UploadCompleted UploadStatus = "completed"
	UploadAborted   UploadStatus = "aborted"
)

// PresignedRequest describes a direct-to-storage presigned HTTP request.
type PresignedRequest struct {
	URL       string
	Headers   map[string]string
	ExpiresAt time.Time
}

// UploadedPart reports one part persisted in object storage for a multipart upload.
type UploadedPart struct {
	PartNumber int32
	Size       int64
}

// SignedPart carries the presigned PUT request for one part of a multipart upload.
type SignedPart struct {
	PartNumber int32
	Size       int64
	Put        PresignedRequest
}

// Upload describes an upload session (single-request PUT or resumable multipart).
type Upload struct {
	ID         string
	ResourceID string
	Namespace  string
	Name       string
	MimeType   string
	Size       int64
	SHA256     string
	Visibility Visibility
	Meta       json.RawMessage
	Status     UploadStatus
	Multipart  bool
	PartSize   int64
	TotalParts int32
	ExpiresAt  time.Time
	CreatedAt  time.Time
}

// Resource is a finalized resource persisted in object storage.
type Resource struct {
	ID         string
	Namespace  string
	Name       string
	MimeType   string
	Size       int64
	SHA256     string
	ObjectKey  string
	Visibility Visibility
	Meta       json.RawMessage
	CreatedAt  time.Time
}

// ResourceWithAccess pairs a finalized Resource with its resolved access URL.
type ResourceWithAccess struct {
	Resource           Resource
	AccessURL          string
	AccessURLExpiresAt *time.Time
}

// CreateUploadInput declares a resource to upload.
type CreateUploadInput struct {
	Namespace  string
	ResourceID string
	Name       string
	MimeType   string
	Size       int64
	SHA256     string
	Visibility Visibility
	Meta       json.RawMessage
	PartSize   int64
}

// CreateUploadResult is returned by CreateUpload.
type CreateUploadResult struct {
	Upload   Upload
	Instant  bool
	Resumed  bool
	Resource *ResourceWithAccess
	Put      *PresignedRequest
}

// GetUploadResult returns an upload session and any multipart parts already uploaded.
type GetUploadResult struct {
	Upload        Upload
	UploadedParts []UploadedPart
}

// SignUploadPartsInput requests presigned PUT URLs for specific multipart part numbers.
type SignUploadPartsInput struct {
	UploadID    string
	PartNumbers []int32
}

// CompleteUploadInput finalizes an upload session and optionally updates resource metadata.
type CompleteUploadInput struct {
	UploadID string
	Meta     json.RawMessage
}

// PutInput streams a resource directly from a backend module without creating an upload session.
type PutInput struct {
	Namespace  string
	ResourceID string
	Name       string
	MimeType   string
	Size       int64
	Visibility Visibility
	Meta       json.RawMessage
	Body       io.Reader
}

// Service manages foundational resources and upload sessions.
// Methods are safe for concurrent use and do not require caller-managed transactions.
type Service interface {
	CreateUpload(ctx context.Context, in *CreateUploadInput) (CreateUploadResult, error)
	GetUpload(ctx context.Context, uploadID string) (GetUploadResult, error)
	SignUploadParts(ctx context.Context, in SignUploadPartsInput) ([]SignedPart, error)
	CompleteUpload(ctx context.Context, in CompleteUploadInput) (ResourceWithAccess, error)
	AbortUpload(ctx context.Context, uploadID string) error

	GetResource(ctx context.Context, resourceID string) (ResourceWithAccess, error)
	BatchGetResources(ctx context.Context, resourceIDs []string) ([]ResourceWithAccess, error)
	DeleteResource(ctx context.Context, resourceID string) error
	Put(ctx context.Context, in *PutInput) (ResourceWithAccess, error)
}
