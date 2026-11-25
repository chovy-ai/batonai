package processimpl

import (
	"errors"
	"log/slog"
	"syscall"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

type activeWriteTxState struct{}

func (activeWriteTxState) ActiveWriteTx() bool { return true }

func TestManagerRejectsWriteTransaction(t *testing.T) {
	t.Parallel()
	manager := New(nil, idgen.UUIDv7{}, trace.New(), slog.New(slog.DiscardHandler))
	txCtx := store.WithWriteTxMarker(t.Context(), activeWriteTxState{})

	if _, err := manager.Start(txCtx, &process.Spec{Path: "/bin/echo"}, nil); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Start inside write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
	if err := manager.Signal(txCtx, "proc-1", syscall.SIGTERM); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Signal inside write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
}
