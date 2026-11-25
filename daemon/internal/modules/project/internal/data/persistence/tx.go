// Package persistence implements SQLite repositories and transaction boundaries for modules/project.
package persistence

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

// Tx adapts store.Store to the project biz transaction interface.
type Tx struct {
	store store.Store
}

// NewTx constructs a transaction adapter backed by store.Store.
func NewTx(storage store.Store) *Tx {
	return &Tx{store: storage}
}

// InTx runs fn inside a SQLite write transaction.
func (t *Tx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("project write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn inside a SQLite read snapshot transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("project read transaction: %w", err)
	}
	return nil
}

// AfterCommit registers fn to run after the enclosing write transaction commits.
func (t *Tx) AfterCommit(ctx context.Context, fn func(context.Context)) {
	t.store.AfterCommit(ctx, func() {
		fn(store.WithoutTx(context.WithoutCancel(ctx)))
	})
}

func nullString(value string) sql.NullString {
	return sql.NullString{String: value, Valid: value != ""}
}

func nullTime(value *time.Time) sql.NullInt64 {
	if value == nil {
		return sql.NullInt64{}
	}
	return sql.NullInt64{Int64: value.UTC().UnixMilli(), Valid: true}
}

func timePtr(value sql.NullInt64) *time.Time {
	if !value.Valid {
		return nil
	}
	ts := time.UnixMilli(value.Int64).UTC()
	return &ts
}

func instant(value int64) time.Time { return time.UnixMilli(value).UTC() }

func boolInt(value bool) int64 {
	if value {
		return 1
	}
	return 0
}
