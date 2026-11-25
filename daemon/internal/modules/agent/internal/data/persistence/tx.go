// Package persistence implements SQLite repositories and transaction boundaries for the agent module.
package persistence

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

// Tx adapts store.Store to the biz transaction interfaces and strips transaction state from AfterCommit callbacks.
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
		return fmt.Errorf("agent write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn inside a SQLite read snapshot transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("agent read transaction: %w", err)
	}
	return nil
}

// AfterCommit registers fn to run after the enclosing write transaction commits, with a clean non-transactional context.
func (t *Tx) AfterCommit(ctx context.Context, fn func(context.Context)) {
	t.store.AfterCommit(ctx, func() {
		fn(store.WithoutTx(context.WithoutCancel(ctx)))
	})
}

func stringValue(value string) sql.NullString {
	return sql.NullString{String: value, Valid: value != ""}
}

func boolInt(value bool) int64 {
	if value {
		return 1
	}
	return 0
}

func instant(value int64) time.Time { return time.UnixMilli(value).UTC() }

func encodeJSON(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode definition field: %w", err)
	}
	return string(data), nil
}

func decodeJSON(data string, target any) error {
	if err := json.Unmarshal([]byte(data), target); err != nil {
		return fmt.Errorf("decode definition field: %w", err)
	}
	return nil
}
