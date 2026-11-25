// Package file implements the user-facing file upload, image import, and read policy.
package file

import (
	"context"
	"fmt"
	"io"
	"mime"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/file/contract"
)

// BlobPutInput passes validated upload fields to the blob store port.
type BlobPutInput struct {
	Body     io.Reader
	Name     string
	MimeType string
	MaxBytes int64
}

// BlobImportInput passes import policy to the blob store port.
type BlobImportInput struct {
	Path          string
	MaxBytes      int64
	CheckMimeType func(string) error
}

// BlobStore persists and opens binary file blobs.
type BlobStore interface {
	Put(ctx context.Context, in BlobPutInput) (contract.Ref, error)
	Import(ctx context.Context, in BlobImportInput) (contract.Ref, error)
	Open(ctx context.Context, id string) (contract.Content, error)
}

// Manager enforces user-facing file size limits and MIME rules.
type Manager struct {
	blobs BlobStore
}

// NewManager constructs a Manager with its blob store port.
func NewManager(blobs BlobStore) *Manager {
	return &Manager{blobs: blobs}
}

// Upload validates metadata and streams the body into storage.
func (m *Manager) Upload(ctx context.Context, in contract.UploadInput) (contract.Ref, error) {
	if in.Size > contract.MaxBytes {
		return contract.Ref{}, contract.ErrTooLarge
	}
	if in.MimeType == "" {
		in.MimeType = "application/octet-stream"
	}
	media, _, err := mime.ParseMediaType(in.MimeType)
	if err != nil || in.Name == "" || in.Body == nil {
		return contract.Ref{}, fmt.Errorf("validate upload: %w", contract.ErrInvalidUpload)
	}
	ref, err := m.blobs.Put(ctx, BlobPutInput{Body: in.Body, Name: in.Name, MimeType: media, MaxBytes: contract.MaxBytes})
	if err != nil {
		return contract.Ref{}, fmt.Errorf("store upload: %w", err)
	}
	return ref, nil
}

// Import copies a local image into storage.
func (m *Manager) Import(ctx context.Context, path string) (contract.Ref, error) {
	ref, err := m.blobs.Import(ctx, BlobImportInput{Path: path, MaxBytes: contract.MaxBytes, CheckMimeType: checkImage})
	if err != nil {
		return contract.Ref{}, fmt.Errorf("import image: %w", err)
	}
	return ref, nil
}

// Open opens stored content for the file route.
func (m *Manager) Open(ctx context.Context, id string) (contract.Content, error) {
	content, err := m.blobs.Open(ctx, id)
	if err != nil {
		return contract.Content{}, fmt.Errorf("open file content: %w", err)
	}
	return content, nil
}

func checkImage(mimeType string) error {
	if !strings.HasPrefix(mimeType, "image/") {
		return contract.ErrImageRequired
	}
	return nil
}
