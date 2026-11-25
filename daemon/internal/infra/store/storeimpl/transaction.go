package storeimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sync/atomic"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

type (
	txKey   struct{ owner *Store }
	readKey struct{ owner *Store }
)

func (txKey) IsStoreTxKey()   {}
func (readKey) IsStoreTxKey() {}

type writeTx struct {
	tx       *sql.Tx
	after    []func()
	poisoned atomic.Bool
	closed   atomic.Bool
}

func (w *writeTx) ActiveWriteTx() bool {
	return w != nil && !w.closed.Load()
}

func (s *Store) activeWrite(ctx context.Context) (*writeTx, bool) {
	tx, ok := ctx.Value(txKey{s}).(*writeTx)
	if !ok || tx == nil || tx.closed.Load() {
		return nil, false
	}
	return tx, true
}

// DB uses the active transaction for this instance, or its read-only pool.
func (s *Store) DB(ctx context.Context) store.DBTX {
	if tx, ok := s.activeWrite(ctx); ok {
		return tx.tx
	}
	if tx, ok := ctx.Value(readKey{s}).(*sql.Tx); ok && tx != nil {
		return tx
	}
	return s.read
}

// InTx joins writes on the same store. The outer owner commits and dispatches notifications.
// A nested failure poisons the enclosing transaction so swallowed errors cannot partially commit.
// A lock wait beyond busy_timeout is returned wrapped with sqlite.ErrBusy.
func (s *Store) InTx(ctx context.Context, fn func(context.Context) error) error {
	if active, ok := s.activeWrite(ctx); ok {
		err := fn(ctx)
		if err != nil {
			active.poisoned.Store(true)
		}
		return err
	}
	if tx, ok := ctx.Value(readKey{s}).(*sql.Tx); ok && tx != nil {
		return errors.New("cannot write from a read transaction")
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
	state := &writeTx{tx: tx}
	defer func() {
		state.closed.Store(true)
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back daemon transaction: %w", rollback))
		}
	}()
	txCtx := store.WithWriteTxMarker(context.WithValue(ctx, txKey{s}, state), state)
	if err := fn(txCtx); err != nil {
		return err
	}
	if state.poisoned.Load() {
		return errors.New("cannot commit transaction after nested transaction error")
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit daemon transaction: %w", err)
	}
	state.closed.Store(true)
	for _, after := range state.after {
		after()
	}
	return nil
}

// AfterCommit registers an action with the outer transaction or runs it immediately.
// Transaction contexts and callbacks are scoped to the synchronous transaction function.
func (s *Store) AfterCommit(ctx context.Context, fn func()) {
	if tx, ok := s.activeWrite(ctx); ok {
		tx.after = append(tx.after, fn)
		return
	}
	fn()
}

// InReadTx runs fn against a snapshot on the read-only connection pool.
func (s *Store) InReadTx(ctx context.Context, fn func(context.Context) error) (err error) {
	if s.DB(ctx) != s.read {
		return fn(ctx)
	}
	tx, err := s.read.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return fmt.Errorf("begin read transaction: %w", err)
	}
	defer func() {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back read transaction: %w", rollback))
		}
	}()
	return fn(context.WithValue(ctx, readKey{s}, tx))
}
