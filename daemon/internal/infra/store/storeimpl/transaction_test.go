package storeimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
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

func TestWriteTxGuards(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	storage, release := New(dir(t.TempDir()), clock.System{}, slog.New(slog.DiscardHandler))
	t.Cleanup(release)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}

	if store.InWriteTx(ctx) {
		t.Fatal("expected InWriteTx to be false outside transaction")
	}

	var capturedTxCtx context.Context
	var afterCommitRan bool
	err := storage.InTx(ctx, func(txCtx context.Context) error {
		capturedTxCtx = txCtx
		if !store.InWriteTx(txCtx) {
			t.Fatal("expected InWriteTx to be true inside write transaction")
		}
		if store.InWriteTx(store.WithoutTx(txCtx)) {
			t.Fatal("expected InWriteTx to be false after WithoutTx")
		}
		if _, err := storage.DB(txCtx).ExecContext(txCtx, "INSERT INTO example_records VALUES ('k1', 'v1')"); err != nil {
			return err
		}
		storage.AfterCommit(txCtx, func() {
			afterCommitRan = true
			if store.InWriteTx(txCtx) {
				t.Error("expected closed write tx to report InWriteTx=false in AfterCommit")
			}
			detached := store.WithoutTx(context.WithoutCancel(txCtx))
			if err := storage.InTx(detached, func(inner context.Context) error {
				_, err := storage.DB(inner).ExecContext(inner, "INSERT INTO example_records VALUES ('k2', 'v2')")
				return err
			}); err != nil {
				t.Errorf("start fresh tx from AfterCommit with WithoutTx: %v", err)
			}
		})
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if !afterCommitRan {
		t.Fatal("expected AfterCommit hook to run")
	}
	if store.InWriteTx(capturedTxCtx) {
		t.Fatal("expected InWriteTx to be false after commit")
	}
	var count int
	if err := storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM example_records").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatalf("expected 2 committed rows, got %d", count)
	}
}

func TestNestedTxErrorPoisonsOuterCommit(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	storage, release := New(dir(t.TempDir()), clock.System{}, slog.New(slog.DiscardHandler))
	t.Cleanup(release)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}

	err := storage.InTx(ctx, func(txCtx context.Context) error {
		if _, err := storage.DB(txCtx).ExecContext(txCtx, "INSERT INTO example_records VALUES ('outer', 'v')"); err != nil {
			return err
		}
		// Nested InTx fails, and the outer caller intentionally swallows the error.
		nestedErr := storage.InTx(txCtx, func(inner context.Context) error {
			if _, execErr := storage.DB(inner).ExecContext(inner, "INSERT INTO example_records VALUES ('inner', 'v')"); execErr != nil {
				return execErr
			}
			return errors.New("nested failure")
		})
		if nestedErr == nil {
			t.Error("expected nested transaction to fail")
		}
		return nil
	})
	if err == nil {
		t.Fatal("expected poisoned outer transaction commit to fail")
	}
	var count int
	if err := storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM example_records").Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 0 {
		t.Fatalf("expected full rollback on poisoned tx, got %d rows", count)
	}
}
