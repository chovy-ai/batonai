package storeimpl

import (
	"context"
	"errors"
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
