package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

type (
	queueStore struct{ db *sql.DB }
	queueTxKey struct{}
)

func (queueTxKey) IsStoreTxKey() {}

type queueTx struct {
	tx      *sql.Tx
	after   []func()
	active  bool
	failure error
}

func (tx *queueTx) ActiveWriteTx() bool { return tx.active }
func newQueueStore(t *testing.T, dir string) *queueStore {
	t.Helper()
	database, err := sqlite.Open(t.Context(), filepath.Join(dir, "queue.sqlite3"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := database.Close(); err != nil {
			t.Error(err)
		}
	})
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	if err := migrate.Apply(t.Context(), database, 0, files); err != nil {
		t.Fatal(err)
	}
	return &queueStore{db: database}
}

func (s *queueStore) DB(ctx context.Context) store.DBTX {
	if tx, ok := ctx.Value(queueTxKey{}).(*queueTx); ok {
		return tx.tx
	}
	return s.db
}

func (s *queueStore) InTx(ctx context.Context, apply func(context.Context) error) error {
	if current, ok := ctx.Value(queueTxKey{}).(*queueTx); ok {
		err := apply(ctx)
		current.failure = errors.Join(current.failure, err)
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	state := &queueTx{tx: tx, active: true}
	inner := store.WithWriteTxMarker(context.WithValue(ctx, queueTxKey{}, state), state)
	err = errors.Join(apply(inner), state.failure)
	state.active = false
	if err != nil {
		return errors.Join(err, tx.Rollback())
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	for _, after := range state.after {
		after()
	}
	return nil
}

func (s *queueStore) InReadTx(ctx context.Context, read func(context.Context) error) error {
	if _, ok := ctx.Value(queueTxKey{}).(*queueTx); ok {
		return read(ctx)
	}
	return s.InTx(ctx, read)
}

func (s *queueStore) AfterCommit(ctx context.Context, after func()) {
	if tx, ok := ctx.Value(queueTxKey{}).(*queueTx); ok {
		tx.after = append(tx.after, after)
		return
	}
	after()
}
