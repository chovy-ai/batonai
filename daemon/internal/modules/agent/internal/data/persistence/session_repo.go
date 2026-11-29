package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
)

// SessionRepo persists agent session summary rows and list sequence counters in SQLite.
type SessionRepo struct {
	store store.Store
}

var (
	_ bizsession.Repo         = (*SessionRepo)(nil)
	_ bizmemory.SessionLookup = (*SessionRepo)(nil)
)

// NewSessionRepo constructs a SessionRepo backed by store.Store.
func NewSessionRepo(storage store.Store) *SessionRepo {
	return &SessionRepo{store: storage}
}

// Create inserts a new agent session row.
func (r *SessionRepo) Create(ctx context.Context, rec *bizsession.Record) (bizsession.Record, error) {
	row, err := r.queries(ctx).CreateAgentSession(ctx, CreateAgentSessionParams{
		ID: rec.ID, AgentID: rec.AgentID, SessionID: rec.RuntimeSessionID, Source: rec.Source,
		CreatedAt: rec.CreatedAt.UnixMilli(), UpdatedAt: rec.UpdatedAt.UnixMilli(), ListSeq: rec.ListSeq,
	})
	if err != nil {
		return bizsession.Record{}, fmt.Errorf("insert agent session: %w", err)
	}
	return sessionFromRow(&row), nil
}

// Get reads a session row owned by key.AgentID.
func (r *SessionRepo) Get(ctx context.Context, key contract.SessionKey) (bizsession.Record, error) {
	row, err := r.queries(ctx).GetAgentSession(ctx, GetAgentSessionParams{AgentID: key.AgentID, ID: key.SessionID})
	if errors.Is(err, sql.ErrNoRows) {
		return bizsession.Record{}, contract.ErrSessionNotFound
	}
	if err != nil {
		return bizsession.Record{}, fmt.Errorf("read agent session: %w", err)
	}
	return sessionFromRow(&row), nil
}

// GetByID reads a session row by its agent session ID.
func (r *SessionRepo) GetByID(ctx context.Context, id string) (bizsession.Record, error) {
	row, err := r.queries(ctx).GetAgentSessionByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return bizsession.Record{}, contract.ErrSessionNotFound
	}
	if err != nil {
		return bizsession.Record{}, fmt.Errorf("read agent session by ID: %w", err)
	}
	return sessionFromRow(&row), nil
}

// GetAgentIDBySessionID resolves the owning agent ID for a session-authenticated memory tool request.
func (r *SessionRepo) GetAgentIDBySessionID(ctx context.Context, sessionID string) (string, error) {
	row, err := r.queries(ctx).GetAgentSessionByID(ctx, sessionID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", contract.ErrSessionNotFound
	}
	if err != nil {
		return "", fmt.Errorf("read memory tool session: %w", err)
	}
	return row.AgentID, nil
}

// List reads session summary rows for an agent filtered by archival flag and cursor.
func (r *SessionRepo) List(ctx context.Context, agentID string, archived bool, afterSeq int64) ([]bizsession.Record, error) {
	rows, err := r.queries(ctx).ListAgentSessions(ctx, ListAgentSessionsParams{
		AgentID: agentID, Archived: boolInt(archived), AfterSeq: afterSeq,
	})
	if err != nil {
		return nil, fmt.Errorf("list agent sessions: %w", err)
	}
	out := make([]bizsession.Record, 0, len(rows))
	for i := range rows {
		out = append(out, sessionFromRow(&rows[i]))
	}
	return out, nil
}

// ListSeq reads the current global agent session list sequence cursor.
func (r *SessionRepo) ListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).AgentSessionListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("read agent session list sequence: %w", err)
	}
	return seq, nil
}

// NextListSeq increments and returns the next global agent session list sequence value.
func (r *SessionRepo) NextListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).NextAgentSessionListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("allocate agent session list sequence: %w", err)
	}
	return seq, nil
}

// Save updates mutable summary fields on an agent session row.
func (r *SessionRepo) Save(ctx context.Context, rec *bizsession.Record) error {
	if err := r.queries(ctx).SaveAgentSession(ctx, SaveAgentSessionParams{
		ID: rec.ID, Title: rec.Title, Archived: boolInt(rec.Archived),
		LastMessagePreview: rec.LastMessagePreview, UpdatedAt: rec.UpdatedAt.UnixMilli(), ListSeq: rec.ListSeq,
	}); err != nil {
		return fmt.Errorf("save agent session summary: %w", err)
	}
	return nil
}

// Delete removes one agent session row.
func (r *SessionRepo) Delete(ctx context.Context, id string) error {
	if err := r.queries(ctx).DeleteAgentSession(ctx, id); err != nil {
		return fmt.Errorf("delete agent session row: %w", err)
	}
	return nil
}

// GetByRuntimeID resolves the owning session by its runtime identifier.
func (r *SessionRepo) GetByRuntimeID(ctx context.Context, id string) (bizsession.Record, error) {
	row, err := r.queries(ctx).GetAgentSessionByRuntimeID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return bizsession.Record{}, contract.ErrSessionNotFound
	}
	if err != nil {
		return bizsession.Record{}, fmt.Errorf("read agent session by runtime ID: %w", err)
	}
	return sessionFromRow(&row), nil
}

func (r *SessionRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func sessionFromRow(row *AgentSession) bizsession.Record {
	return bizsession.Record{
		ID:                 row.ID,
		Source:             row.Source,
		AgentID:            row.AgentID,
		RuntimeSessionID:   row.SessionID,
		Title:              row.Title,
		Archived:           row.Archived != 0,
		LastMessagePreview: row.LastMessagePreview,
		CreatedAt:          instant(row.CreatedAt),
		UpdatedAt:          instant(row.UpdatedAt),
		ListSeq:            row.ListSeq,
	}
}
