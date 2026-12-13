// Package persistence implements SQLite repositories and transaction boundaries for delegation.
package persistence

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
)

// Tx adapts store.Store to delegation's biz transaction interface.
type Tx struct {
	store store.Store
}

var _ bizdel.Tx = (*Tx)(nil)

// NewTx constructs a Tx adapter backed by store.Store.
func NewTx(storage store.Store) *Tx {
	return &Tx{store: storage}
}

// InTx runs fn inside a SQLite write transaction.
func (t *Tx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("delegation write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn inside a SQLite read snapshot transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("delegation read transaction: %w", err)
	}
	return nil
}

// AfterCommit registers fn to run after the enclosing transaction commits with a clean context.
func (t *Tx) AfterCommit(ctx context.Context, fn func(context.Context)) {
	t.store.AfterCommit(ctx, func() {
		fn(store.WithoutTx(context.WithoutCancel(ctx)))
	})
}

func nullString(s string) sql.NullString {
	return sql.NullString{String: s, Valid: s != ""}
}

func boolInt(b bool) int64 {
	if b {
		return 1
	}
	return 0
}

func instant(ms int64) time.Time { return time.UnixMilli(ms).UTC() }
