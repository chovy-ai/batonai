// Package storage adapts infra/filestore to the file module's BlobStore port.
package storage

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/file/contract"
	bizfile "github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/biz/file"
)

// FileStoreAdapter bridges bizfile.BlobStore to infra/filestore.Service.
type FileStoreAdapter struct {
	files filestore.Service
}

var _ bizfile.BlobStore = (*FileStoreAdapter)(nil)

// New constructs a FileStoreAdapter.
func New(files filestore.Service) *FileStoreAdapter {
	return &FileStoreAdapter{files: files}
}

// Put writes a stream into the daemon file store.
func (a *FileStoreAdapter) Put(ctx context.Context, in bizfile.BlobPutInput) (contract.Ref, error) {
	value, err := a.files.Put(ctx, filestore.PutInput{
		Body:     in.Body,
		Name:     in.Name,
		MimeType: in.MimeType,
		MaxBytes: in.MaxBytes,
	})
	if errors.Is(err, filestore.ErrTooLarge) {
		return contract.Ref{}, fmt.Errorf("%w: %w", contract.ErrTooLarge, err)
	}
	if err != nil {
		return contract.Ref{}, fmt.Errorf("filestore put: %w", err)
	}
	return toRef(&value), nil
}

// Import copies a local file into the daemon file store.
func (a *FileStoreAdapter) Import(ctx context.Context, in bizfile.BlobImportInput) (contract.Ref, error) {
	value, err := a.files.Import(ctx, filestore.ImportInput{
		Path:          in.Path,
		MaxBytes:      in.MaxBytes,
		CheckMimeType: in.CheckMimeType,
	})
	if err != nil {
		return contract.Ref{}, fmt.Errorf("filestore import: %w", err)
	}
	return toRef(&value), nil
}

// Open opens a stored file and maps missing records to contract.ErrNotFound.
func (a *FileStoreAdapter) Open(ctx context.Context, id string) (contract.Content, error) {
	value, err := a.files.Open(ctx, id)
	if errors.Is(err, filestore.ErrNotFound) {
		return contract.Content{}, fmt.Errorf("%w: %w", contract.ErrNotFound, err)
	}
	if err != nil {
		return contract.Content{}, fmt.Errorf("filestore open: %w", err)
	}
	return contract.Content{Ref: toRef(&value.File), CreatedAt: value.CreatedAt, Body: value.Body}, nil
}

func toRef(value *filestore.File) contract.Ref {
	return contract.Ref{ID: value.ID, Name: value.Name, MimeType: value.MimeType, Size: value.Size}
}
