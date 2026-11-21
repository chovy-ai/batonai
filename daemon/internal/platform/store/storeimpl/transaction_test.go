package storeimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
)

type dir string

func (d dir) Data() string { return string(d) }

func TestInTxReportsBusy(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	root := t.TempDir()
	s, cleanup := New(dir(root), clock.System{}, slog.New(slog.DiscardHandler))
	t.Cleanup(cleanup)
	if err := s.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	other, err := sqlite.Open(ctx, filepath.Join(root, store.Filename), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := other.Close(); err != nil {
			t.Error(err)
		}
	})
	conn, err := other.Conn(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.ExecContext(ctx, "BEGIN IMMEDIATE"); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := conn.ExecContext(context.WithoutCancel(ctx), "ROLLBACK"); err != nil {
			t.Error(err)
		}
		if err := conn.Close(); err != nil {
			t.Error(err)
		}
	})
	err = s.InTx(ctx, func(ctx context.Context) error {
		_, err := s.DB(ctx).ExecContext(ctx, "CREATE TABLE busy_probe (id INTEGER)")
		return err
	})
	if !errors.Is(err, sqlite.ErrBusy) {
		t.Fatalf("want sqlite.ErrBusy, got %v", err)
	}
}

func TestInReadTxUsesOneSnapshot(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	storage, release := New(dir(t.TempDir()), clock.System{}, slog.New(slog.DiscardHandler))
	t.Cleanup(release)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	count := func(ctx context.Context) (int, error) {
		var count int
		err := storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM example_records").Scan(&count)
		return count, err
	}
	if err := storage.InReadTx(ctx, func(readCtx context.Context) error {
		first, err := count(readCtx)
		if err != nil || first != 0 {
			return fmt.Errorf("read before concurrent write: count=%d error=%w", first, err)
		}
		if err := storage.InTx(ctx, func(writeCtx context.Context) error {
			_, err := storage.DB(writeCtx).ExecContext(writeCtx, "INSERT INTO example_records VALUES ('id', 'value')")
			return err
		}); err != nil {
			return err
		}
		second, err := count(readCtx)
		if err != nil || second != first {
			return fmt.Errorf("read after concurrent write: count=%d error=%w", second, err)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	if got, err := count(ctx); err != nil || got != 1 {
		t.Fatalf("read committed count = %d, error = %v", got, err)
	}
}
