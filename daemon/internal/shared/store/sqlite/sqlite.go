// Package sqlite opens daemon SQLite connections with consistent connection-local PRAGMAs.
package sqlite

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"

	"modernc.org/sqlite"

	"github.com/chovy-ai/batonai/shared/errs"
)

// ErrBusy reports a write that could not acquire the database lock within busy_timeout.
// Callers may retry; the daemon maps it to Connect Unavailable.
var ErrBusy = errs.New(200001, "database_busy", "database busy")

// Open verifies the database and returns a write pool with one connection or a read-only pool.
func Open(ctx context.Context, path string, readOnly bool) (*sql.DB, error) {
	dsn := url.URL{Scheme: "file", Path: path}
	params := url.Values{"_pragma": {"busy_timeout(5000)", "foreign_keys(1)", "synchronous(NORMAL)"}}
	if readOnly {
		params.Set("mode", "ro")
		params.Add("_pragma", "query_only(1)")
	} else {
		params.Add("_pragma", "journal_mode(WAL)")
	}
	dsn.RawQuery = params.Encode()
	db, err := sql.Open("sqlite", dsn.String())
	if err != nil {
		return nil, fmt.Errorf("open SQLite: %w", err)
	}
	if readOnly {
		db.SetMaxOpenConns(4)
	} else {
		db.SetMaxOpenConns(1)
	}
	if err := db.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("connect to SQLite: %w", errors.Join(err, db.Close()))
	}
	return db, nil
}

// Corrupt identifies SQLite corruption and invalid database files, including extended codes.
func Corrupt(err error) bool {
	sqlErr, ok := errors.AsType[*sqlite.Error](err)
	return ok && (sqlErr.Code()&0xff == 11 || sqlErr.Code()&0xff == 26)
}

// Busy identifies a write that waited past busy_timeout for the database lock.
func Busy(err error) bool {
	sqlErr, ok := errors.AsType[*sqlite.Error](err)
	return ok && (sqlErr.Code()&0xff == 5 || sqlErr.Code()&0xff == 6)
}

// Backup produces a standalone snapshot including committed WAL contents.
func Backup(ctx context.Context, db *sql.DB, path string) error {
	if _, err := db.ExecContext(ctx, "VACUUM INTO ?", path); err != nil {
		return fmt.Errorf("snapshot SQLite database: %w", err)
	}
	return nil
}
