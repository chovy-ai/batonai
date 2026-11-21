package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
)

func TestFileStorageDedupLimitAndTransactionalReferences(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	clock, logger := clock.System{}, slog.New(slog.DiscardHandler)
	storage, release := storeimpl.New(paths, clock, logger)
	t.Cleanup(release)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	files := filestoreimpl.New(paths, storage, clock, idgen.UUIDv7{}, logger)
	put := func(text, name string) (filestore.File, error) {
		return files.Put(ctx, filestore.PutInput{Body: strings.NewReader(text), Name: name, MimeType: "text/plain", MaxBytes: 8})
	}
	first, err := put("payload", "first.txt")
	if err != nil {
		t.Fatal(err)
	}
	second, err := put("payload", "second.txt")
	if err != nil || second.ID != first.ID || second.Name != first.Name {
		t.Fatalf("deduplicate = %+v, %v", second, err)
	}
	if _, err := put("too many bytes", "limit.txt"); !errors.Is(err, filestore.ErrTooLarge) {
		t.Fatalf("size limit = %v", err)
	}
	checkFileReferences(t, storage, files, first.ID)
	content, err := files.Open(ctx, first.ID)
	if err != nil {
		t.Fatal(err)
	}
	got, err := io.ReadAll(content.Body)
	if err := errors.Join(err, content.Body.Close()); err != nil || string(got) != "payload" {
		t.Fatalf("read persisted content = %q, %v", got, err)
	}
}

func checkFileReferences(t *testing.T, storage *storeimpl.Store, files filestore.Service, id string) {
	t.Helper()
	ctx := t.Context()
	owner := filestore.Owner{Kind: "agentconversation", ID: "test"}
	rolledBack := errors.New("rollback fixture")
	if err := storage.InTx(ctx, func(ctx context.Context) error {
		if err := files.Retain(ctx, id, owner); err != nil {
			return err
		}
		return rolledBack
	}); !errors.Is(err, rolledBack) {
		t.Fatalf("expected rollback, got %v", err)
	}
	assertFileReferences(t, storage, 0)
	if err := files.Retain(ctx, id, owner); err != nil {
		t.Fatal(err)
	}
	if err := storage.InTx(ctx, func(ctx context.Context) error {
		if err := files.Release(ctx, owner); err != nil {
			return err
		}
		return rolledBack
	}); !errors.Is(err, rolledBack) {
		t.Fatalf("expected rollback, got %v", err)
	}
	assertFileReferences(t, storage, 1)
	if err := files.Release(ctx, owner); err != nil {
		t.Fatal(err)
	}
	assertFileReferences(t, storage, 0)
}

func assertFileReferences(t *testing.T, storage *storeimpl.Store, want int) {
	t.Helper()
	ctx := t.Context()
	var count int
	err := storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM file_ref").Scan(&count)
	if err != nil || count != want {
		t.Fatalf("file references = %d, want %d, error %v", count, want, err)
	}
}
