// Package fileimpl implements the user-facing file limits and import policy.
package fileimpl

import (
	"context"
	"errors"
	"fmt"
	"mime"
	"strings"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/biz/file"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
)

// Service implements file commands using the platform store.
type Service struct{ files filestore.Service }

var _ file.Service = (*Service)(nil)

// ProviderSet binds the user-facing file service.
var ProviderSet = wire.NewSet(New, wire.Bind(new(file.Service), new(*Service)))

// New assembles the file service.
func New(files filestore.Service) *Service { return &Service{files} }

// Upload validates metadata and streams the body into storage.
func (s *Service) Upload(ctx context.Context, in file.UploadInput) (file.Ref, error) {
	if in.Size > file.MaxBytes {
		return file.Ref{}, file.ErrTooLarge
	}
	if in.MimeType == "" {
		in.MimeType = "application/octet-stream"
	}
	media, _, err := mime.ParseMediaType(in.MimeType)
	if err != nil || in.Name == "" || in.Body == nil {
		return file.Ref{}, fmt.Errorf("validate upload: %w", file.ErrInvalidUpload)
	}
	value, err := s.files.Put(ctx, filestore.PutInput{Body: in.Body, Name: in.Name, MimeType: media, MaxBytes: file.MaxBytes})
	if errors.Is(err, filestore.ErrTooLarge) {
		return file.Ref{}, fmt.Errorf("store upload: %w: %w", file.ErrTooLarge, err)
	}
	if err != nil {
		return file.Ref{}, fmt.Errorf("store upload: %w", err)
	}
	return ref(&value), nil
}

// Import copies a local image into storage.
func (s *Service) Import(ctx context.Context, path string) (file.Ref, error) {
	value, err := s.files.Import(ctx, filestore.ImportInput{Path: path, MaxBytes: file.MaxBytes, CheckMimeType: checkImage})
	if err != nil {
		return file.Ref{}, fmt.Errorf("import image: %w", err)
	}
	return ref(&value), nil
}

// Open opens stored content for the file route.
func (s *Service) Open(ctx context.Context, id string) (file.Content, error) {
	value, err := s.files.Open(ctx, id)
	if errors.Is(err, filestore.ErrNotFound) {
		return file.Content{}, fmt.Errorf("open file content: %w: %w", file.ErrNotFound, err)
	}
	if err != nil {
		return file.Content{}, fmt.Errorf("open file content: %w", err)
	}
	return file.Content{Ref: ref(&value.File), CreatedAt: value.CreatedAt, Body: value.Body}, nil
}

func checkImage(mimeType string) error {
	if !strings.HasPrefix(mimeType, "image/") {
		return file.ErrImageRequired
	}
	return nil
}

func ref(value *filestore.File) file.Ref {
	return file.Ref{ID: value.ID, Name: value.Name, MimeType: value.MimeType, Size: value.Size}
}
