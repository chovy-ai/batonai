// Package filestoreimpl implements daemon-owned file storage.
package filestoreimpl

import (
	"bufio"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	queries "github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Location supplies the daemon's private data directory.
type Location interface {
	Data() string
}

// Service stores files and reference records.
type Service struct {
	dir    string
	store  store.Store
	clock  clock.Clock
	ids    idgen.Generator
	logger *slog.Logger
}

var _ filestore.Service = (*Service)(nil)

// ProviderSet binds the file storage contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(filestore.Service), new(*Service)))

// New resolves the private storage directory without opening it.
func New(loc Location, storage store.Store, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) *Service {
	return &Service{filepath.Join(loc.Data(), "files"), storage, clk, ids, logger.With("module", "filestore")}
}

// Put writes content through a size-limited temporary file before registering it.
func (s *Service) Put(ctx context.Context, in filestore.PutInput) (_ filestore.File, err error) {
	if err := os.MkdirAll(s.dir, 0o700); err != nil {
		return filestore.File{}, fmt.Errorf("create file storage directory: %w", err)
	}
	temp, err := os.CreateTemp(s.dir, ".upload-*")
	if err != nil {
		return filestore.File{}, fmt.Errorf("create file upload: %w", err)
	}
	defer func() {
		if remove := os.Remove(temp.Name()); remove != nil && !errors.Is(remove, os.ErrNotExist) {
			err = errors.Join(err, fmt.Errorf("remove temporary upload: %w", remove))
		}
	}()
	digest := sha256.New()
	size, copyErr := io.Copy(io.MultiWriter(temp, digest), io.LimitReader(contextReader{ctx, in.Body}, in.MaxBytes+1))
	if closeErr := temp.Close(); copyErr != nil || closeErr != nil {
		return filestore.File{}, fmt.Errorf("write file upload: %w", errors.Join(copyErr, closeErr))
	}
	if size > in.MaxBytes {
		return filestore.File{}, filestore.ErrTooLarge
	}
	return s.register(ctx, in, temp.Name(), hex.EncodeToString(digest.Sum(nil)), size)
}

// Import checks the selected regular file's media type and copies it into storage.
func (s *Service) Import(ctx context.Context, in filestore.ImportInput) (_ filestore.File, err error) {
	if !filepath.IsAbs(in.Path) {
		return filestore.File{}, filestore.ErrInvalidSource
	}
	path, err := filepath.EvalSymlinks(in.Path)
	if err != nil {
		return filestore.File{}, fmt.Errorf("resolve file source: %w: %w", filestore.ErrInvalidSource, err)
	}
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		return filestore.File{}, fmt.Errorf("inspect file source: %w", errors.Join(filestore.ErrInvalidSource, err))
	}
	if info.Size() > in.MaxBytes {
		return filestore.File{}, filestore.ErrTooLarge
	}
	source, err := os.OpenInRoot(filepath.Dir(path), filepath.Base(path))
	if err != nil {
		return filestore.File{}, fmt.Errorf("open file source: %w", err)
	}
	defer func() {
		if closeErr := source.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("close file source: %w", closeErr))
		}
	}()
	body := bufio.NewReader(source)
	contentType, err := detectType(body)
	if err != nil {
		return filestore.File{}, err
	}
	if in.CheckMimeType != nil {
		if err := in.CheckMimeType(contentType); err != nil {
			return filestore.File{}, fmt.Errorf("validate file source: %w", err)
		}
	}
	return s.Put(ctx, filestore.PutInput{Body: body, Name: filepath.Base(in.Path), MimeType: contentType, MaxBytes: in.MaxBytes})
}

func detectType(body *bufio.Reader) (string, error) {
	data, err := body.Peek(512)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", fmt.Errorf("detect source media type: %w", err)
	}
	contentType, _, err := mime.ParseMediaType(http.DetectContentType(data))
	if err != nil {
		return "", fmt.Errorf("parse source media type: %w", err)
	}
	return contentType, nil
}

// Get reads file metadata from the caller's transaction or the read pool.
func (s *Service) Get(ctx context.Context, id string) (filestore.File, error) {
	row, err := queries.New(s.store.DB(ctx)).FileByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return filestore.File{}, fmt.Errorf("find stored file: %w: %w", filestore.ErrNotFound, err)
	}
	if err != nil {
		return filestore.File{}, fmt.Errorf("find stored file: %w", err)
	}
	return s.file(&row), nil
}

// Open opens a stored file for range reads.
func (s *Service) Open(ctx context.Context, id string) (filestore.Content, error) {
	file, err := s.Get(ctx, id)
	if err != nil {
		return filestore.Content{}, err
	}
	body, err := os.OpenInRoot(s.dir, filepath.Base(file.Path))
	if err != nil {
		return filestore.Content{}, fmt.Errorf("open stored file: %w", err)
	}
	return filestore.Content{File: file, Body: body}, nil
}

// Retain registers a reference in the current write transaction.
func (s *Service) Retain(ctx context.Context, id string, owner filestore.Owner) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		if err := queries.New(s.store.DB(ctx)).Retain(ctx, queries.RetainParams{
			FileID: id, OwnerKind: owner.Kind, OwnerID: owner.ID, CreatedAt: s.clock.Now().UnixMilli(),
		}); err != nil {
			return fmt.Errorf("retain stored file: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("retain file owner: %w", err)
	}
	return nil
}

// Release clears the owner's file references in the current write transaction.
func (s *Service) Release(ctx context.Context, owner filestore.Owner) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		if err := queries.New(s.store.DB(ctx)).Release(ctx, queries.ReleaseParams{OwnerKind: owner.Kind, OwnerID: owner.ID}); err != nil {
			return fmt.Errorf("release stored file references: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("release file owner: %w", err)
	}
	return nil
}

func (s *Service) register(ctx context.Context, in filestore.PutInput, temp, digest string, size int64) (filestore.File, error) {
	var file filestore.File
	var saved string
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		q := queries.New(s.store.DB(ctx))
		existing, err := q.FileByDigest(ctx, digest)
		if err == nil {
			file = s.file(&existing)
			return nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("read file digest: %w", err)
		}
		id, err := s.ids.New()
		if err != nil {
			return fmt.Errorf("assign file ID: %w", err)
		}
		row := queries.File{
			ID: id.String(), Sha256: digest, Path: id.String(), Name: in.Name,
			MimeType: in.MimeType, Size: size, CreatedAt: s.clock.Now().UnixMilli(),
		}
		if err := q.InsertFile(ctx, queries.InsertFileParams(row)); err != nil {
			return fmt.Errorf("insert file record: %w", err)
		}
		path := filepath.Join(s.dir, row.Path)
		if err := os.Rename(temp, path); err != nil {
			return fmt.Errorf("move upload into storage: %w", err)
		}
		saved = path
		file = s.file(&row)
		return nil
	})
	if err != nil {
		if saved != "" {
			if remove := os.Remove(saved); remove != nil && !errors.Is(remove, os.ErrNotExist) {
				err = errors.Join(err, fmt.Errorf("remove unregistered content: %w", remove))
			}
		}
		return filestore.File{}, fmt.Errorf("register stored file: %w", err)
	}
	return file, nil
}

func (s *Service) file(row *queries.File) filestore.File {
	return filestore.File{
		ID: row.ID, Name: row.Name, Path: filepath.Join(s.dir, row.Path),
		MimeType: row.MimeType, Size: row.Size, CreatedAt: time.UnixMilli(row.CreatedAt).UTC(),
	}
}

type contextReader struct {
	ctx  context.Context
	body io.Reader
}

func (r contextReader) Read(dst []byte) (int, error) {
	if err := r.ctx.Err(); err != nil {
		return 0, fmt.Errorf("read file body: %w", err)
	}
	n, err := r.body.Read(dst)
	if err != nil && !errors.Is(err, io.EOF) {
		return n, fmt.Errorf("read file body: %w", err)
	}
	if err != nil {
		return n, io.EOF
	}
	return n, nil
}
