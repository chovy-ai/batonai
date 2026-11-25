// Package persistence implements SQLite repositories and transaction boundaries for modules/issue.
package persistence

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

// Tx adapts store.Store to the issue biz transaction interfaces.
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
		return fmt.Errorf("issue write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn inside a SQLite read snapshot transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("issue read transaction: %w", err)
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

func nullInt32(value *int32) sql.NullInt64 {
	if value == nil {
		return sql.NullInt64{}
	}
	return sql.NullInt64{Int64: int64(*value), Valid: true}
}

func int32Ptr(value sql.NullInt64) *int32 {
	if !value.Valid {
		return nil
	}
	clamped := min(max(value.Int64, math.MinInt32), math.MaxInt32)
	v := int32(clamped)
	return &v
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

func encodeJSON[T any](v []T) (string, error) {
	if len(v) == 0 {
		return "[]", nil
	}
	raw, err := json.Marshal(v)
	if err != nil {
		return "", fmt.Errorf("encode json array: %w", err)
	}
	return string(raw), nil
}

func decodeJSON[T any](raw string) ([]T, error) {
	if strings.TrimSpace(raw) == "" || raw == "[]" {
		return nil, nil
	}
	var out []T
	if err := json.Unmarshal([]byte(raw), &out); err != nil {
		return nil, fmt.Errorf("decode json array: %w", err)
	}
	return out, nil
}

func isUniqueConstraintErr(err error) bool {
	if err == nil {
		return false
	}
	return strings.Contains(err.Error(), "UNIQUE constraint failed")
}
