// Package persistence implements SQLite persistence repositories and transaction hooks for agentconversation.
package persistence

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// Tx adapts infra/store.Store to the domain transaction port and strips closed transactions in AfterCommit.
type Tx struct {
	store store.Store
}

var _ conversation.Tx = (*Tx)(nil)

// NewTx constructs a Tx adapter backed by storage.
func NewTx(storage store.Store) *Tx {
	return &Tx{store: storage}
}

// InTx executes fn inside a SQLite write transaction.
func (t *Tx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("agentconversation write tx: %w", err)
	}
	return nil
}

// InReadTx executes fn inside a SQLite read transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("agentconversation read tx: %w", err)
	}
	return nil
}

// AfterCommit schedules fn to run after the transaction commits with a detached, non-transactional context.
func (t *Tx) AfterCommit(ctx context.Context, fn func(context.Context)) {
	post := store.WithoutTx(context.WithoutCancel(ctx))
	t.store.AfterCommit(ctx, func() {
		fn(post)
	})
}

func nullString(value string) sql.NullString {
	return sql.NullString{String: value, Valid: value != ""}
}

func nullInt(value int64, valid bool) sql.NullInt64 {
	return sql.NullInt64{Int64: value, Valid: valid}
}

func flag(value bool) int64 {
	if value {
		return 1
	}
	return 0
}
