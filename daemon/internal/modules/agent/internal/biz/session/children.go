package session

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// BeforeDelete registers synchronous transactional cleanup during module assembly.
func (s *AgentSession) BeforeDelete(hook func(context.Context, string) error) {
	s.beforeDelete = append(s.beforeDelete, hook)
}

// SessionByRuntimeID resolves a runtime owner without requiring a mutable agent definition.
func (s *AgentSession) SessionByRuntimeID(ctx context.Context, id string) (contract.Session, error) {
	rec, err := s.repo.GetByRuntimeID(ctx, id)
	if err != nil {
		return contract.Session{}, fmt.Errorf("resolve agent runtime owner: %w", err)
	}
	return s.readSummary(ctx, &rec)
}

// CreateChildSession creates both owner and runtime rows in the caller's transaction.
func (s *AgentSession) CreateChildSession(ctx context.Context, input *contract.ChildSessionInput) (contract.Session, error) {
	if input == nil || !validDirectory(input.Cwd) || input.ParentSessionID == "" {
		return contract.Session{}, errs.ErrInvalidArgument
	}
	id, err := s.newID()
	if err != nil {
		return contract.Session{}, err
	}
	var out contract.Session
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		def, err := s.activeAgent(ctx, input.AgentID)
		if err != nil {
			return err
		}
		settings := def.Config.Settings
		settings.PermissionMode = input.PermissionMode
		rt, err := s.runtime.Create(ctx, &CreateRuntimeInput{AgentID: input.AgentID, SessionID: id, Provider: def.Config.Provider, Cwd: input.Cwd, Settings: settings, ParentSessionID: input.ParentSessionID, Title: input.Title})
		if err != nil {
			return fmt.Errorf("create child agent runtime: %w", err)
		}
		now := s.clock.Now()
		rec, err := s.repo.Create(ctx, &Record{ID: id, AgentID: input.AgentID, RuntimeSessionID: rt.ID, Title: input.Title, Source: contract.SourceDelegation, CreatedAt: now, UpdatedAt: now})
		if err != nil {
			return fmt.Errorf("create child agent owner: %w", err)
		}
		rec.Title = input.Title
		out, err = s.saveSession(ctx, &rec, &rt)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("create child agent session: %w", err)
	}
	return out, nil
}

// CancelChildSession interrupts precisely the tracked task turn without pausing its queue.
func (s *AgentSession) CancelChildSession(ctx context.Context, key contract.SessionKey, turnID string) error {
	return s.changeAvailableSession(ctx, key, true, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("read child agent runtime: %w", err)
		}
		if rec.Source != contract.SourceDelegation {
			return errs.ErrInvalidArgument
		}
		followup, err := s.runtime.CancelChild(ctx, rt.ParentSessionID, rt.ID, turnID)
		if err != nil {
			return fmt.Errorf("cancel child agent turn: %w", err)
		}
		s.tx.AfterCommit(ctx, func(post context.Context) { s.runFollowup(post, rec.ID, followup) })
		return nil
	})
}

// DeleteChildSession performs parent-owned deletion, including an archived agent's children.
func (s *AgentSession) DeleteChildSession(ctx context.Context, key contract.SessionKey) error {
	return s.deleteSession(ctx, key, true)
}
