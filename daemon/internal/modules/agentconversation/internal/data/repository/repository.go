// Package repository implements the conversation engine's storage and transaction interfaces over
// the module's sqlc queries and the daemon store. Every method runs on the transaction carried by
// ctx (or on its own outside one), maps rows to the biz row types and wraps failures with the
// query it ran; a missing row is reported through an ok result, never as an error. Repo is
// stateless and safe for concurrent use.
package repository

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// Repo is the SQLite-backed conversation repository and transaction scope.
type Repo struct {
	store store.Store
}

var (
	_ conversation.Repository  = (*Repo)(nil)
	_ conversation.Transaction = (*Repo)(nil)
)

// New builds the repository without IO.
func New(storage store.Store) *Repo { return &Repo{store: storage} }

// InTx runs fn in the daemon's write transaction, joining the caller's.
func (r *Repo) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := r.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("run conversation write transaction: %w", err)
	}
	return nil
}

// InReadTx runs fn in a read snapshot, or in the caller's transaction.
func (r *Repo) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if err := r.store.InReadTx(ctx, fn); err != nil {
		return fmt.Errorf("run conversation read transaction: %w", err)
	}
	return nil
}

// AfterCommit runs fn after the outermost write transaction commits.
func (r *Repo) AfterCommit(ctx context.Context, fn func()) { r.store.AfterCommit(ctx, fn) }

// WithoutTx returns ctx without its transaction.
func (r *Repo) WithoutTx(ctx context.Context) context.Context { return store.WithoutTx(ctx) }

// RequireNoWriteTx fails with store.ErrInWriteTx inside a write transaction.
func (r *Repo) RequireNoWriteTx(ctx context.Context) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	return nil
}

func (r *Repo) q(ctx context.Context) *db.Queries { return db.New(r.store.DB(ctx)) }

func null(value string) sql.NullString { return sql.NullString{String: value, Valid: value != ""} }

func nullInt(value int64) sql.NullInt64 { return sql.NullInt64{Int64: value, Valid: true} }

// nonZero stores zero as NULL.
func nonZero(value int64) sql.NullInt64 { return sql.NullInt64{Int64: value, Valid: value != 0} }

func flag(value bool) int64 {
	if value {
		return 1
	}
	return 0
}

func instant(ms int64) time.Time { return time.UnixMilli(ms).UTC() }

func missing(err error) bool { return errors.Is(err, sql.ErrNoRows) }

func count32(value int64) int32 {
	return int32(min(max(value, 0), math.MaxInt32))
}

func reasonOf(code sql.NullInt64, msg sql.NullString) *contract.Reason {
	if !code.Valid {
		return nil
	}
	return &contract.Reason{Code: count32(code.Int64), Msg: msg.String}
}

func reasonColumns(reason *contract.Reason) (sql.NullInt64, sql.NullString) {
	if reason == nil {
		return sql.NullInt64{}, sql.NullString{}
	}
	return nullInt(int64(reason.Code)), null(reason.Msg)
}

// found turns a missing row into ok=false.
func found(what string, err error) (bool, error) {
	if missing(err) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("select %s: %w", what, err)
	}
	return true, nil
}
