// Package contract defines the user-facing daemon file operations and size limits.
package contract

import (
	"context"
	"io"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// MaxBytes is the largest accepted upload or imported image.
const MaxBytes = 25 * 1024 * 1024

var (
	// ErrImageRequired reports that only images can be imported.
	ErrImageRequired = errs.New(203001, "file_image_required", "only images can be imported")
	// ErrInvalidUpload reports that invalid file upload.
	ErrInvalidUpload = errs.New(203002, "invalid_file_upload", "invalid file upload")
	// ErrTooLarge reports that file exceeds the size limit.
	ErrTooLarge = errs.New(203003, "file_too_large", "file exceeds the size limit")
	// ErrNotFound reports that stored file not found.
	ErrNotFound = errs.New(203004, "file_content_not_found", "stored file not found")
)

// Ref is file metadata exposed to callers.
type Ref struct {
	ID       string `json:"file_id"`
	Name     string `json:"name"`
	MimeType string `json:"mime_type"`
	Size     int64  `json:"size"`
}

// UploadInput describes a raw file upload.
type UploadInput struct {
	Body     io.Reader
	Name     string
	MimeType string
	Size     int64
}

// Content is opened file content. The caller closes Body.
type Content struct {
	Ref
	CreatedAt time.Time
	Body      io.ReadSeekCloser
}

// Service stores uploads and imported images, and opens saved files for reading.
type Service interface {
	Upload(context.Context, UploadInput) (Ref, error)
	Import(context.Context, string) (Ref, error)
	Open(context.Context, string) (Content, error)
}
