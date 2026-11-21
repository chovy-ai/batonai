package agentimpl

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (s *Service) changeSession(ctx context.Context, key agent.SessionKey, change func(context.Context, *db.AgentSession, *db.Agent) error) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.readSession(ctx, key)
		if err != nil {
			return err
		}
		definition, err := s.activeAgent(ctx, row.AgentID)
		if err != nil {
			return err
		}
		return change(ctx, &row, &definition)
	})
	if err != nil {
		return fmt.Errorf("change agent session: %w", err)
	}
	return nil
}

func (s *Service) updateSession(ctx context.Context, key agent.SessionKey, update func(context.Context, *db.AgentSession) (bool, error)) (agent.Session, error) {
	var out agent.Session
	err := s.changeSession(ctx, key, func(ctx context.Context, row *db.AgentSession, _ *db.Agent) error {
		changed, err := update(ctx, row)
		if err != nil {
			return err
		}
		if !changed {
			out, err = s.readSummary(ctx, row)
			return err
		}
		runtime, err := s.runtime.Get(ctx, row.SessionID)
		if err != nil {
			return fmt.Errorf("read updated agent runtime session: %w", err)
		}
		out, err = s.saveSession(ctx, row, &runtime)
		return err
	})
	return out, err
}

// UpdateSession changes a session's title and archive flag.
func (s *Service) UpdateSession(ctx context.Context, key agent.SessionKey, patch agent.SessionPatch) (agent.Session, error) {
	return s.updateSession(ctx, key, func(_ context.Context, row *db.AgentSession) (bool, error) {
		title, archived := row.Title, row.Archived
		apply(&row.Title, patch.Title)
		if patch.Archived != nil {
			row.Archived = boolInt(*patch.Archived)
		}
		return row.Title != title || row.Archived != archived, nil
	})
}

// UpdateSettings updates the session's own provider settings.
func (s *Service) UpdateSettings(ctx context.Context, key agent.SessionKey, patch agent.SettingsPatch) (agent.Session, error) {
	if err := s.applyPermission(ctx, key, patch); err != nil {
		return agent.Session{}, err
	}
	return s.updateSession(ctx, key, func(ctx context.Context, row *db.AgentSession) (bool, error) {
		_, changes, err := s.runtime.UpdateSettings(ctx, row.SessionID, patch)
		if err != nil {
			return false, fmt.Errorf("update agent session settings: %w", err)
		}
		return changes != (agentrun.SettingsPatch{}), nil
	})
}

func (s *Service) applyPermission(ctx context.Context, key agent.SessionKey, patch agent.SettingsPatch) error {
	if patch.PermissionMode == nil {
		return nil
	}
	row, err := s.readSession(ctx, key)
	if err != nil {
		return err
	}
	if _, err := s.activeAgent(ctx, row.AgentID); err != nil {
		return err
	}
	session, err := s.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("read settings before applying agent permission: %w", err)
	}
	settings, valid := session.Settings.WithPatch(patch)
	if !valid {
		return agentrun.ErrInvalidPermission
	}
	if settings.PermissionMode != session.Settings.PermissionMode {
		if err := s.runtime.ApplyPermission(ctx, row.SessionID, settings.PermissionMode); err != nil {
			return fmt.Errorf("update agent runtime permission: %w", err)
		}
	}
	return nil
}

// SetDirectory changes the working directory before a session has any turns.
func (s *Service) SetDirectory(ctx context.Context, key agent.SessionKey, cwd string) (agent.Session, error) {
	if !validDirectory(cwd) {
		return agent.Session{}, errs.ErrInvalidArgument
	}
	return s.updateSession(ctx, key, func(ctx context.Context, row *db.AgentSession) (bool, error) {
		changed, err := s.runtime.SetCwd(ctx, row.SessionID, cwd)
		if errors.Is(err, agentrun.ErrStarted) {
			return false, agent.ErrDirectoryLocked
		}
		if err != nil {
			return false, fmt.Errorf("set agent session directory: %w", err)
		}
		return changed, nil
	})
}

// DeleteSession removes both database rows together, then discards the snapshot and runtime handle.
func (s *Service) DeleteSession(ctx context.Context, key agent.SessionKey) error {
	return s.changeSession(ctx, key, func(ctx context.Context, row *db.AgentSession, _ *db.Agent) error {
		followup, err := s.runtime.Delete(ctx, row.SessionID)
		if err != nil {
			return fmt.Errorf("delete agent runtime session: %w", err)
		}
		q := s.queries(ctx)
		if err := q.DeleteAgentSession(ctx, row.ID); err != nil {
			return fmt.Errorf("delete agent session row: %w", err)
		}
		seq, err := q.NextAgentSessionListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate agent session deletion sequence: %w", err)
		}
		s.store.AfterCommit(ctx, func() {
			s.publish(ctx, agent.TopicAgentSessions, deletedSession{
				Type: agent.PushAgentSessionDeleted, AgentID: row.AgentID, ID: row.ID, ListSeq: seq,
			})
			cleanup := context.WithoutCancel(ctx)
			if err := s.memory.DeleteSnapshot(cleanup, row.AgentID, row.ID); err != nil {
				s.logger.WarnContext(ctx, "delete agent session memory snapshot", "agent_session_id", row.ID, "error", err)
			}
			s.runFollowup(cleanup, row.ID, followup)
		})
		return nil
	})
}

type deletedSession struct {
	Type    string `json:"type"`
	AgentID string `json:"agent_id"`
	ID      string `json:"agent_session_id"`
	ListSeq int64  `json:"list_seq"`
}
