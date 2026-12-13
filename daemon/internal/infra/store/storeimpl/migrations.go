package storeimpl

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
)

// retiredSchema drops every table of the retired 0001-0033 history.
//
//go:embed retired.sql
var retiredSchema string

// resetRetiredSchema drops the tables of a database whose migration history this build no
// longer carries (B12), so the baseline can be applied to an empty schema. It is irreversible
// and makes no backup.
func resetRetiredSchema(ctx context.Context, db *sql.DB) (err error) {
	conn, err := db.Conn(ctx)
	if err != nil {
		return fmt.Errorf("reserve connection to clear retired schema: %w", err)
	}
	defer func() {
		if closeErr := conn.Close(); closeErr != nil {
			err = errors.Join(err, fmt.Errorf("release connection after clearing retired schema: %w", closeErr))
		}
	}()
	// Foreign keys cannot be toggled inside a transaction, and dropping a referenced table first
	// would otherwise fail.
	if _, err := conn.ExecContext(ctx, "PRAGMA foreign_keys = OFF"); err != nil {
		return fmt.Errorf("disable foreign keys to clear retired schema: %w", err)
	}
	clearErr := dropRetired(ctx, conn)
	if _, err := conn.ExecContext(ctx, "PRAGMA foreign_keys = ON"); err != nil {
		clearErr = errors.Join(clearErr, fmt.Errorf("enable foreign keys after clearing retired schema: %w", err))
	}
	if clearErr != nil {
		return clearErr
	}
	if _, err := conn.ExecContext(ctx, "VACUUM"); err != nil {
		return fmt.Errorf("reclaim space after clearing retired schema: %w", err)
	}
	return nil
}

func dropRetired(ctx context.Context, conn *sql.Conn) error {
	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin clearing retired schema: %w", err)
	}
	if _, err := tx.ExecContext(ctx, retiredSchema); err != nil {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back clearing retired schema: %w", rollback))
		}
		return fmt.Errorf("drop retired tables: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit clearing retired schema: %w", err)
	}
	return nil
}
