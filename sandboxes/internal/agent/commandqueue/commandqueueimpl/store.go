// Package commandqueueimpl implements the agent sandbox's SQLite command queue, its server client,
// the executor runner and the DeliverCommands handler.
package commandqueueimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"time"

	_ "modernc.org/sqlite" // Registers the pure-Go "sqlite" driver.

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
)

// Local statuses of a stored command.
const (
	statusQueued  = "queued"
	statusDone    = "done"
	statusDropped = "dropped"
	statusFailed  = "failed"
)

const schema = `
CREATE TABLE IF NOT EXISTS command (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL,
    turn_id TEXT NOT NULL,
    native_session_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT NOT NULL,
    received_at INTEGER NOT NULL,
    finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS command_conversation_idx ON command (conversation_id, status, seq);
CREATE INDEX IF NOT EXISTS command_finished_idx ON command (finished_at);
`

// Store is the SQLite command table under the sandbox home (C25).
type Store struct {
	db *sql.DB
}

// OpenStore opens (and creates) the queue database at path.
func OpenStore(ctx context.Context, path string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return nil, fmt.Errorf("create command queue directory: %w", err)
	}
	params := url.Values{"_pragma": {"busy_timeout(5000)", "journal_mode(WAL)", "synchronous(NORMAL)"}}
	dsn := url.URL{Scheme: "file", Path: path, RawQuery: params.Encode()}
	db, err := sql.Open("sqlite", dsn.String())
	if err != nil {
		return nil, fmt.Errorf("open command queue: %w", err)
	}
	db.SetMaxOpenConns(1)
	if _, err := db.ExecContext(ctx, schema); err != nil {
		return nil, errors.Join(fmt.Errorf("create command queue schema: %w", err), db.Close())
	}
	return &Store{db: db}, nil
}

// Close closes the database.
func (s *Store) Close() error {
	if err := s.db.Close(); err != nil {
		return fmt.Errorf("close command queue: %w", err)
	}
	return nil
}

// Insert stores commands, ignoring ids already present, and returns every id now stored.
func (s *Store) Insert(ctx context.Context, cmds []commandqueue.Command, now time.Time) ([]string, error) {
	if len(cmds) == 0 {
		return nil, nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("begin command insert: %w", err)
	}
	defer func() {
		// Rollback after Commit returns sql.ErrTxDone; nothing to do either way.
		if rbErr := tx.Rollback(); rbErr != nil {
			return
		}
	}()
	ids := make([]string, 0, len(cmds))
	for i := range cmds {
		c := &cmds[i]
		if c.ID == "" {
			continue
		}
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO command (id, conversation_id, seq, kind, turn_id, native_session_id, payload, status, error, received_at, finished_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?, NULL)
			ON CONFLICT (id) DO NOTHING
		`, c.ID, c.ConversationID, c.Seq, c.Kind, c.TurnID, c.NativeSessionID, c.Payload, statusQueued, now.UnixMilli()); err != nil {
			return nil, fmt.Errorf("insert command %s: %w", c.ID, err)
		}
		ids = append(ids, c.ID)
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("commit command insert: %w", err)
	}
	return ids, nil
}

// Heads returns the lowest-seq queued command of each conversation, oldest first.
func (s *Store) Heads(ctx context.Context, limit int) ([]commandqueue.Command, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT c.id, c.conversation_id, c.seq, c.kind, c.turn_id, c.native_session_id, c.payload
		FROM command c
		JOIN (
			SELECT conversation_id, MIN(seq) AS seq FROM command WHERE status = ? GROUP BY conversation_id
		) h ON h.conversation_id = c.conversation_id AND h.seq = c.seq
		WHERE c.status = ?
		ORDER BY c.received_at ASC
		LIMIT ?
	`, statusQueued, statusQueued, limit)
	if err != nil {
		return nil, fmt.Errorf("query queued commands: %w", err)
	}
	defer func() {
		// rows.Err below reports iteration failures.
		if closeErr := rows.Close(); closeErr != nil {
			return
		}
	}()
	var out []commandqueue.Command
	for rows.Next() {
		var c commandqueue.Command
		if err := rows.Scan(&c.ID, &c.ConversationID, &c.Seq, &c.Kind, &c.TurnID, &c.NativeSessionID, &c.Payload); err != nil {
			return nil, fmt.Errorf("scan queued command: %w", err)
		}
		out = append(out, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate queued commands: %w", err)
	}
	return out, nil
}

// Finish records a command's final local status.
func (s *Store) Finish(ctx context.Context, id, status, errMsg string, now time.Time) error {
	if _, err := s.db.ExecContext(ctx, `
		UPDATE command SET status = ?, error = ?, finished_at = ? WHERE id = ?
	`, status, errMsg, now.UnixMilli(), id); err != nil {
		return fmt.Errorf("finish command %s: %w", id, err)
	}
	return nil
}

// QueuedCount returns how many commands wait to run.
func (s *Store) QueuedCount(ctx context.Context) (int, error) {
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM command WHERE status = ?`, statusQueued).Scan(&n); err != nil {
		return 0, fmt.Errorf("count queued commands: %w", err)
	}
	return n, nil
}

// PurgeFinished deletes commands finished before cutoff.
func (s *Store) PurgeFinished(ctx context.Context, cutoff time.Time) (int64, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM command WHERE finished_at IS NOT NULL AND finished_at < ?`, cutoff.UnixMilli())
	if err != nil {
		return 0, fmt.Errorf("purge finished commands: %w", err)
	}
	n, err := res.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("count purged commands: %w", err)
	}
	return n, nil
}
