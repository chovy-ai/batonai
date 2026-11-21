// Package store provides the daemon transaction boundary and context-bound SQL execution.
package store

import (
	"context"
	"database/sql"
)

// Filename is the database file under the daemon data directory.
const Filename = "baton.sqlite3"

// DBTX is the SQL execution interface used by generated queries.
type DBTX interface {
	PrepareContext(context.Context, string) (*sql.Stmt, error)
	ExecContext(context.Context, string, ...any) (sql.Result, error)
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

// TxRunner starts a write transaction or joins the caller's transaction. A write that waited past
// busy_timeout returns an error wrapping sqlite.ErrBusy (infra/store/sqlite).
type TxRunner interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
}

// Store supplies the caller's transaction or a read-only connection pool.
//
//go:generate go tool mockgen -destination=storetest/mock.go -package=storetest github.com/chovy-ai/batonai/daemon/internal/platform/store Store,TxRunner,DBTX
type Store interface {
	TxRunner
	DB(context.Context) DBTX
	// InReadTx reads one consistent snapshot and joins any existing transaction.
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	// AfterCommit runs fn following a successful commit. Without a transaction it runs immediately.
	AfterCommit(ctx context.Context, fn func())
}
