package agentmemoryimpl

import (
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

func TestMemoryLifecycle(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	now := clock.NewManual(time.Unix(1760000000, 0))
	s := New(home.Paths{Root: t.TempDir()}, now, slog.New(slog.DiscardHandler))
	const id, path = "agent", "reference/guide.md"
	entry := agentmemory.Entry{
		Path: path, Title: "Guide", Description: "Short description", Body: "Contains the unique kelp marker.", Source: "user",
	}
	input := agentmemory.Write{Entry: entry}
	created, err := s.Write(ctx, id, &input)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Write(ctx, id, &input); !errors.Is(err, agentmemory.ErrExists) {
		t.Fatalf("duplicate create: %v", err)
	}
	input.Update, input.ExpectedUpdatedAt = true, &created.UpdatedAt
	revised, err := s.Write(ctx, id, &input)
	if err != nil || !revised.UpdatedAt.After(created.UpdatedAt) || !revised.CreatedAt.Equal(created.CreatedAt) {
		t.Fatalf("version did not advance: %+v, %v", revised, err)
	}
	if _, err := s.Write(ctx, id, &input); !errors.Is(err, agentmemory.ErrConflict) {
		t.Fatalf("stale update: %v", err)
	}
	if hits, err := s.Search(ctx, id, "kelp"); err != nil || len(hits) != 1 || hits[0].Path != path {
		t.Fatalf("FTS results: %v, %v", hits, err)
	}
	missing := agentmemory.Entry{Path: "reference/missing.md"}
	if _, err := s.Write(ctx, id, &agentmemory.Write{Update: true, Entry: missing}); !errors.Is(err, agentmemory.ErrNotFound) {
		t.Fatalf("update missing entry: %v", err)
	}
	verifyTrash(t, s, &input, &revised)
	now.Advance(retention + time.Second)
	if err := s.prune(ctx); err != nil {
		t.Fatal(err)
	}
	if entries, err := s.ListTrash(ctx, id); err != nil || len(entries) != 0 {
		t.Fatalf("trash after expiration: %v, %v", entries, err)
	}
}

func TestMemorySizeIncludesStoredFrontmatter(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	s := New(home.Paths{Root: t.TempDir()}, clock.System{}, slog.New(slog.DiscardHandler))
	const id, path = "agent", "feedback/size.md"
	created, err := s.Write(ctx, id, &agentmemory.Write{
		Path: path, Title: "容量", Description: "UTF-8 字节", Body: "你好", Source: "user",
	})
	if err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(filepath.Join(s.Root(id), path))
	if err != nil {
		t.Fatal(err)
	}
	read, err := s.Read(ctx, id, path)
	if err != nil {
		t.Fatal(err)
	}
	listed, err := s.List(ctx, id)
	if err != nil || len(listed) != 1 {
		t.Fatalf("list stored memory: %v, %v", listed, err)
	}
	for _, entry := range []agentmemory.Entry{created, read, listed[0]} {
		if entry.Size != info.Size() || entry.Size <= int64(len(entry.Body)) {
			t.Fatalf("stored size = %d, file size = %d", entry.Size, info.Size())
		}
	}
}

func TestMemoryRejectsLinksAndSerializesCreates(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	s := New(home.Paths{Root: t.TempDir()}, clock.System{}, slog.New(slog.DiscardHandler))
	root := s.Root("agent")
	if err := os.MkdirAll(root, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(t.TempDir(), filepath.Join(root, "reference")); err != nil {
		t.Fatal(err)
	}
	entry := agentmemory.Entry{Path: "reference/link.md", Title: "Guide", Body: "content"}
	input := agentmemory.Write{Entry: entry}
	if _, err := s.Write(ctx, "agent", &input); !errors.Is(err, agentmemory.ErrPath) {
		t.Fatalf("write through link: %v", err)
	}
	input.Path = "feedback/same.md"
	const attempts = 4
	results := make(chan error, attempts)
	var group sync.WaitGroup
	group.Add(attempts)
	for range attempts {
		safego.Go(func() {
			defer group.Done()
			_, err := s.Write(ctx, "agent", &input)
			results <- err
		}, func(recovered any) { results <- safego.Recovered(recovered) })
	}
	group.Wait()
	close(results)
	successes := 0
	for err := range results {
		switch {
		case err == nil:
			successes++
		case errors.Is(err, agentmemory.ErrExists):
		default:
			t.Fatal(err)
		}
	}
	if successes != 1 {
		t.Fatalf("successful creates: %d", successes)
	}
}

func verifyTrash(t *testing.T, s *Service, input *agentmemory.Write, revised *agentmemory.Entry) {
	t.Helper()
	ctx := t.Context()
	const id = "agent"
	trash, err := s.Delete(ctx, id, input.Path)
	if err != nil {
		t.Fatal(err)
	}
	input.ExpectedUpdatedAt, input.Update = nil, false
	if _, err := s.Write(ctx, id, input); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Restore(ctx, id, trash); !errors.Is(err, agentmemory.ErrConflict) {
		t.Fatalf("occupied restore path: %v", err)
	}
	if err := s.Clear(ctx, id); err != nil {
		t.Fatal(err)
	}
	if entries, err := s.List(ctx, id); err != nil || len(entries) != 0 {
		t.Fatalf("active entries after clear: %v, %v", entries, err)
	}
	if entries, err := s.ListTrash(ctx, id); err != nil || len(entries) != 2 {
		t.Fatalf("trash after clear: %v, %v", entries, err)
	}
	restored, err := s.Restore(ctx, id, trash)
	if err != nil || restored.Body != revised.Body || restored.Source != revised.Source {
		t.Fatalf("restored memory: %+v, %v", restored, err)
	}
}
