package agentimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
	"github.com/chovy-ai/batonai/shared/errs"
)

const ownerKind = "agent"

func (s *Service) readSession(ctx context.Context, key agent.SessionKey) (db.AgentSession, error) {
	row, err := s.queries(ctx).GetAgentSession(ctx, db.GetAgentSessionParams{AgentID: key.AgentID, ID: key.SessionID})
	if errors.Is(err, sql.ErrNoRows) {
		return row, agent.ErrSessionNotFound
	}
	if err != nil {
		return row, fmt.Errorf("read agent session: %w", err)
	}
	return row, nil
}

func (s *Service) activeAgent(ctx context.Context, id string) (db.Agent, error) {
	row, err := readAgentRow(ctx, s.queries(ctx), id)
	if err == nil && row.ArchivedAt.Valid {
		err = agent.ErrAgentArchived
	}
	return row, err
}

// CreateSession persists a lazy managed session and copies the agent's initial settings.
func (s *Service) CreateSession(ctx context.Context, id, cwd string) (agent.Session, error) {
	if !validDirectory(cwd) {
		return agent.Session{}, errs.ErrInvalidArgument
	}
	sessionID, err := s.newID()
	if err != nil {
		return agent.Session{}, err
	}
	var out agent.Session
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.activeAgent(ctx, id)
		if err != nil {
			return err
		}
		provider := agentrun.Provider(row.Provider)
		runtime, err := s.runtime.Create(ctx, &agentrun.CreateInput{
			Owner: agentrun.Owner{Kind: ownerKind, ID: sessionID}, Provider: provider, Cwd: cwd,
			Home: filepath.Join(s.paths.Data(), "agents", id, "home", row.Provider),
			Settings: agentrun.Settings{
				Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String,
				ServiceTier: row.ServiceTier.String, PermissionMode: agentrun.PermissionMode(row.PermissionMode),
			},
		})
		if err != nil {
			return fmt.Errorf("create agent runtime session: %w", err)
		}
		now := s.clock.Now().UnixMilli()
		entry, err := s.queries(ctx).CreateAgentSession(ctx, db.CreateAgentSessionParams{
			ID: sessionID, AgentID: id, SessionID: runtime.ID, CreatedAt: now, UpdatedAt: now,
		})
		if err != nil {
			return fmt.Errorf("insert agent session: %w", err)
		}
		out, err = s.saveSession(ctx, &entry, &runtime)
		return err
	})
	if err != nil {
		return agent.Session{}, fmt.Errorf("create agent session: %w", err)
	}
	return out, nil
}

func validDirectory(cwd string) bool { return filepath.IsAbs(cwd) && !strings.ContainsRune(cwd, 0) }

func sessionSummary(row *db.AgentSession, runtime *agentrun.Session) agent.Session {
	return agent.Session{
		ID: row.ID, AgentID: row.AgentID, Title: row.Title, Archived: row.Archived != 0,
		LastMessagePreview: row.LastMessagePreview, ListSeq: row.ListSeq,
		CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
		Provider: runtime.Provider, Cwd: runtime.Cwd, Settings: runtime.Settings, ActiveTurnID: runtime.ActiveTurnID,
		LastSeq: runtime.LastSeq, PendingInteractions: runtime.PendingInteractions,
	}
}

// ListSessions reads summaries and their list sequence from a consistent database snapshot.
func (s *Service) ListSessions(ctx context.Context, id string, archived bool, after int64) (agent.SessionPage, error) {
	if after < 0 {
		return agent.SessionPage{}, errs.ErrInvalidArgument
	}
	var out agent.SessionPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		if _, err := readAgentRow(ctx, q, id); err != nil {
			return err
		}
		seq, err := q.AgentSessionListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read agent session list sequence: %w", err)
		}
		rows, err := q.ListAgentSessions(ctx, db.ListAgentSessionsParams{AgentID: id, Archived: boolInt(archived), AfterSeq: after})
		if err != nil {
			return fmt.Errorf("list agent sessions: %w", err)
		}
		out.ListSeq = seq
		out.Sessions, err = s.sessionSummaries(ctx, rows)
		return err
	})
	if err != nil {
		return agent.SessionPage{}, fmt.Errorf("read agent session list: %w", err)
	}
	return out, nil
}

func (s *Service) sessionSummaries(ctx context.Context, rows []db.AgentSession) ([]agent.Session, error) {
	ids := make([]string, len(rows))
	for i := range rows {
		ids[i] = rows[i].SessionID
	}
	runtimes, err := s.runtime.GetMany(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("read agent runtime sessions: %w", err)
	}
	byID := make(map[string]*agentrun.Session, len(runtimes))
	for i := range runtimes {
		byID[runtimes[i].ID] = &runtimes[i]
	}
	out := make([]agent.Session, 0, len(rows))
	for i := range rows {
		runtime := byID[rows[i].SessionID]
		if runtime == nil {
			return nil, fmt.Errorf("agent session %s has no runtime session: %w", rows[i].ID, errs.ErrInternal)
		}
		out = append(out, sessionSummary(&rows[i], runtime))
	}
	return out, nil
}

// GetSession returns a session only when its key names the owning agent.
func (s *Service) GetSession(ctx context.Context, key agent.SessionKey) (agent.Session, error) {
	var out agent.Session
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.readSession(ctx, key)
		if err != nil {
			return err
		}
		out, err = s.readSummary(ctx, &row)
		return err
	})
	if err != nil {
		return agent.Session{}, fmt.Errorf("read agent session summary: %w", err)
	}
	return out, nil
}

func (s *Service) readSummary(ctx context.Context, row *db.AgentSession) (agent.Session, error) {
	runtime, err := s.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return agent.Session{}, fmt.Errorf("read agent runtime session: %w", err)
	}
	return sessionSummary(row, &runtime), nil
}

// ListTurns returns paged turn content from the owned runtime session.
func (s *Service) ListTurns(ctx context.Context, key agent.SessionKey, before int64, limit int32) (agent.TurnPage, error) {
	var page agent.TurnPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.readSession(ctx, key)
		if err != nil {
			return err
		}
		page, err = s.runtime.ListTurns(ctx, row.SessionID, before, limit)
		if err != nil {
			return fmt.Errorf("read agent session turns: %w", err)
		}
		return nil
	})
	if err != nil {
		return agent.TurnPage{}, fmt.Errorf("read agent session turns snapshot: %w", err)
	}
	return page, nil
}

// ListEvents returns durable events following the requested cursor.
func (s *Service) ListEvents(ctx context.Context, key agent.SessionKey, after int64, limit int32) (agent.EventPage, error) {
	if after < 0 || limit < 0 {
		return agent.EventPage{}, errs.ErrInvalidArgument
	}
	var page agent.EventPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.readSession(ctx, key)
		if err != nil {
			return err
		}
		page, err = s.runtime.ListEvents(ctx, row.SessionID, after, limit)
		if err != nil {
			return fmt.Errorf("read agent session events: %w", err)
		}
		return nil
	})
	if err != nil {
		return agent.EventPage{}, fmt.Errorf("read agent session events snapshot: %w", err)
	}
	return page, nil
}
