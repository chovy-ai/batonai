package storeimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
)

type txKey struct{ owner *Store }

type writeTx struct {
	tx    *sql.Tx
	after []func()
}

// DB uses the active transaction for this instance, or its read-only pool.
func (s *Store) DB(ctx context.Context) store.DBTX {
	if tx, ok := ctx.Value(txKey{s}).(*writeTx); ok {
		return tx.tx
	}
	return s.read
}

// InTx joins writes on the same store. The outer owner commits and dispatches notifications.
// A lock wait beyond busy_timeout is returned wrapped with sqlite.ErrBusy.
func (s *Store) InTx(ctx context.Context, fn func(context.Context) error) error {
	if _, ok := ctx.Value(txKey{s}).(*writeTx); ok {
		return fn(ctx)
	}
	err := s.runTx(ctx, fn)
	if err != nil && sqlite.Busy(err) {
		return fmt.Errorf("%w: %w", sqlite.ErrBusy, err)
	}
	return err
}

func (s *Store) runTx(ctx context.Context, fn func(context.Context) error) (err error) {
	tx, err := s.write.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin daemon transaction: %w", err)
	}
	defer func() {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back daemon transaction: %w", rollback))
		}
	}()
	state := &writeTx{tx: tx}
	if err := fn(context.WithValue(ctx, txKey{s}, state)); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit daemon transaction: %w", err)
	}
	for _, after := range state.after {
		after()
	}
	return nil
}

// AfterCommit registers an action with the outer transaction or runs it immediately.
// Transaction contexts and callbacks are scoped to the synchronous transaction function.
func (s *Store) AfterCommit(ctx context.Context, fn func()) {
	if tx, ok := ctx.Value(txKey{s}).(*writeTx); ok {
		tx.after = append(tx.after, fn)
		return
	}
	fn()
}
