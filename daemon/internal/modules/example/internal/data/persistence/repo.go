// Package persistence implements SQLite storage and commit notifications for the example module.
package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
)

// Repo adapts SQLite queries and the stream hub to the example biz ports.
type Repo struct {
	store  store.Store
	stream stream.Hub
	logger *slog.Logger
}

// NewRepo constructs the SQLite-backed example repository.
func NewRepo(storage store.Store, hub stream.Hub, logger *slog.Logger) *Repo {
	return &Repo{store: storage, stream: hub, logger: logger.With("module", "example")}
}

// InTx runs fn inside the daemon SQLite write transaction.
func (r *Repo) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := r.store.InTx(ctx, fn); err != nil {
		return fmt.Errorf("example transaction: %w", err)
	}
	return nil
}

// AfterCommit schedules fn after the surrounding write transaction commits.
func (r *Repo) AfterCommit(ctx context.Context, fn func()) {
	r.store.AfterCommit(ctx, fn)
}

// Create inserts one example record.
func (r *Repo) Create(ctx context.Context, record contract.Record) error {
	if err := New(r.store.DB(ctx)).Create(ctx, CreateParams{ID: record.ID, Value: record.Value}); err != nil {
		return fmt.Errorf("insert example record row: %w", err)
	}
	return nil
}

// Get reads one example record by ID.
func (r *Repo) Get(ctx context.Context, id string) (contract.Record, error) {
	row, err := New(r.store.DB(ctx)).Get(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Record{}, fmt.Errorf("select example record: %w: %w", contract.ErrNotFound.With("id", id), err)
	}
	if err != nil {
		return contract.Record{}, fmt.Errorf("select example record: %w", err)
	}
	return contract.Record{ID: row.ID, Value: row.Value}, nil
}

// NotifyCreated publishes a topic change after commit without carrying any transaction handle.
func (r *Repo) NotifyCreated(ctx context.Context, recordID string) {
	post := store.WithoutTx(ctx)
	if err := r.stream.Publish("example", nil); err != nil {
		r.logger.WarnContext(post, "publish example change failed", "record_id", recordID, "error", err)
	}
}
