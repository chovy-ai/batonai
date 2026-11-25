// Package store provides the daemon transaction boundary and context-bound SQL execution.
package store

import (
	"context"
	"database/sql"
	"errors"
)

// Filename is the database file under the daemon data directory.
const Filename = "baton.sqlite3"

// ErrInWriteTx reports an operation forbidden inside an active SQLite write transaction
// (such as spawning child processes or performing external provider I/O).
var ErrInWriteTx = errors.New("operation forbidden inside an active write transaction")

// TxContextKey marks context keys owned by a store implementation so WithoutTx can strip
// all read/write transaction handles without knowing the concrete store instance.
type TxContextKey interface {
	IsStoreTxKey()
}

// WriteTxState reports whether a context-bound write transaction is still open.
type WriteTxState interface {
	ActiveWriteTx() bool
}

type writeTxMarkerKey struct{}

// IsStoreTxKey marks writeTxMarkerKey for stripping by WithoutTx.
func (writeTxMarkerKey) IsStoreTxKey() {}

// WithWriteTxMarker attaches state so InWriteTx can observe active write transactions across stores.
func WithWriteTxMarker(ctx context.Context, state WriteTxState) context.Context {
	return context.WithValue(ctx, writeTxMarkerKey{}, state)
}

// InWriteTx reports whether ctx currently carries an active (unclosed) store write transaction.
func InWriteTx(ctx context.Context) bool {
	if ctx == nil {
		return false
	}
	state, ok := ctx.Value(writeTxMarkerKey{}).(WriteTxState)
	return ok && state != nil && state.ActiveWriteTx()
}

type withoutTxContext struct{ context.Context }

func (c withoutTxContext) Value(key any) any {
	if _, ok := key.(TxContextKey); ok {
		return nil
	}
	return c.Context.Value(key)
}

// WithoutTx returns a derived context stripped of any active read or write transaction handle
// while preserving cancellation, deadlines, tracing, and other non-transaction values.
func WithoutTx(ctx context.Context) context.Context {
	if ctx == nil {
		return nil
	}
	return withoutTxContext{Context: ctx}
}

// DBTX is the SQL execution interface used by generated queries.
type DBTX interface {
	PrepareContext(context.Context, string) (*sql.Stmt, error)
	ExecContext(context.Context, string, ...any) (sql.Result, error)
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// TxRunner starts a write transaction or joins the caller's transaction. A write that waited past
// busy_timeout returns an error wrapping sqlite.ErrBusy (shared/store/sqlite).
type TxRunner interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
}

// Store supplies the caller's transaction or a read-only connection pool.
//
//go:generate go tool mockgen -destination=storetest/mock.go -package=storetest github.com/chovy-ai/batonai/daemon/internal/infra/store Store,TxRunner,DBTX
type Store interface {
	TxRunner
	DB(context.Context) DBTX
	// InReadTx reads one consistent snapshot and joins any existing transaction.
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	// AfterCommit runs fn following a successful commit. Without a transaction it runs immediately.
	AfterCommit(ctx context.Context, fn func())
}
