// Package persistence implements SQLite repositories and transaction boundaries for modules/im.
package persistence

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
)

// Tx adapts store.Store to biz transaction interfaces and strips transaction state from AfterCommit callbacks.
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
		return fmt.Errorf("im write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn inside a SQLite read snapshot transaction.
func (t *Tx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := t.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("im read transaction: %w", err)
	}
	return nil
}

// AfterCommit registers fn to run after the enclosing write transaction commits, with a clean non-transactional context.
func (t *Tx) AfterCommit(ctx context.Context, fn func(context.Context)) {
	t.store.AfterCommit(ctx, func() {
		fn(store.WithoutTx(context.WithoutCancel(ctx)))
	})
}

func boolInt(v bool) int64 {
	if v {
		return 1
	}
	return 0
}

func instant(ms int64) time.Time {
	return time.UnixMilli(ms).UTC()
}

func nullInstant(v sql.NullInt64) *time.Time {
	if !v.Valid {
		return nil
	}
	t := instant(v.Int64)
	return &t
}

func mapBotConstraintError(err error) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	if strings.Contains(msg, "UNIQUE constraint failed") {
		if strings.Contains(msg, "im_bot.agent_id") || strings.Contains(msg, "im_bot_enabled_agent_platform") {
			return fmt.Errorf("%w: %w", contract.ErrBotAgentConflict, err)
		}
		if strings.Contains(msg, "im_bot.app_key") || strings.Contains(msg, "im_bot_enabled_app_key") {
			return fmt.Errorf("%w: %w", contract.ErrBotAppConflict, err)
		}
	}
	return err
}
