// Package filestore stores local file content by digest and tracks transactional owner references.
package filestore

import (
	"context"
	"io"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrNotFound reports that stored file not found.
	ErrNotFound = errs.New(204001, "file_not_found", "stored file not found")
	// ErrTooLarge reports that file exceeds the size limit.
	ErrTooLarge = errs.New(204002, "stored_file_too_large", "file exceeds the size limit")
	// ErrInvalidSource reports that path must point to a regular file.
	ErrInvalidSource = errs.New(204003, "invalid_file_source", "path must point to a regular file")
)

// File is metadata and the daemon-local path of stored content.
type File struct {
	ID        string
	Path      string
	Name      string
	MimeType  string
	Size      int64
	CreatedAt time.Time
}

// Owner identifies a business resource that uses stored content.
type Owner struct {
	Kind string
	ID   string
}

// PutInput describes content to store. The caller closes Body if it owns a stream.
type PutInput struct {
	Body     io.Reader
	Name     string
	MimeType string
	MaxBytes int64
}

// ImportInput selects a local file to copy, with optional content type validation.
type ImportInput struct {
	Path          string
	MaxBytes      int64
	CheckMimeType func(string) error
}

// Content is an opened stored file. The caller must close it.
type Content struct {
	File
	Body io.ReadSeekCloser
}

// Service is concurrency-safe. Put and Import own their write transactions. Retain and
// Release participate in the caller's transaction if one exists.
type Service interface {
	Put(context.Context, PutInput) (File, error)
	Import(context.Context, ImportInput) (File, error)
	Get(context.Context, string) (File, error)
	Open(context.Context, string) (Content, error)
	Retain(context.Context, string, Owner) error
	Release(context.Context, Owner) error
}
