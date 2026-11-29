package session

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
)

// OnEvents updates the owning session summary in the provider callback's transaction.
func (s *AgentSession) OnEvents(ctx context.Context, rt *RuntimeSession, events []contract.SessionEvent) error {
	rec, err := s.repo.GetByID(ctx, rt.OwnerID)
	if err != nil {
		return fmt.Errorf("read agent session for runtime events: %w", err)
	}
	return s.recordEvents(ctx, &rec, rt, events, false)
}

// RecoverAll recovers runtime sessions owned by the agent module during daemon startup.
func (s *AgentSession) RecoverAll(ctx context.Context) error {
	sessions, err := s.runtime.ListRecoverable(ctx)
	if err != nil {
		return fmt.Errorf("list recoverable agent sessions: %w", err)
	}
	for i := range sessions {
		if err := s.recoverSession(ctx, &sessions[i]); err != nil {
			return err
		}
	}
	return nil
}

func (s *AgentSession) recoverSession(ctx context.Context, rt *RuntimeSession) error {
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		events, err := s.runtime.Recover(ctx, rt.ID)
		if err != nil {
			return fmt.Errorf("recover agent runtime session: %w", err)
		}
		if len(events) == 0 {
			return nil
		}
		updated, err := s.runtime.Get(ctx, rt.ID)
		if err != nil {
			return fmt.Errorf("read recovered agent runtime session: %w", err)
		}
		return s.OnEvents(ctx, &updated, events)
	})
	if err != nil {
		return fmt.Errorf("recover agent session: %w", err)
	}
	return nil
}

func (s *AgentSession) recordEvents(
	ctx context.Context,
	rec *Record,
	rt *RuntimeSession,
	events []contract.SessionEvent,
	update bool,
) error {
	for i := range events {
		event := &events[i]
		switch event.Type {
		case contract.EventMessageCreated:
			var message contract.Message
			if err := json.Unmarshal(event.Payload, &message); err != nil {
				return fmt.Errorf("decode agent session message: %w", err)
			}
			if message.Kind != "delegation" {
				rec.LastMessagePreview = excerpt(message.Text, 160)
				if rec.Title == "" && message.Role == "user" {
					rec.Title = excerpt(message.Text, 80)
				}
			}
			update = true
		case contract.EventTurnCompleted, contract.EventInteractionRequested, contract.EventInteractionResolved:
			update = true
		}
	}
	if len(events) > 0 {
		agentID := rec.AgentID
		sessionID := rec.ID
		s.tx.AfterCommit(ctx, func(postCtx context.Context) {
			s.publisher.PublishSessionEvents(postCtx, sessionID, events)
			s.notifyObservers(postCtx, agentID, sessionID, rt.ID, events)
		})
	}
	if update {
		_, err := s.saveSession(ctx, rec, rt)
		return err
	}
	return nil
}

func (s *AgentSession) saveSession(ctx context.Context, rec *Record, rt *RuntimeSession) (contract.Session, error) {
	seq, err := s.repo.NextListSeq(ctx)
	if err != nil {
		return contract.Session{}, fmt.Errorf("allocate agent session list sequence: %w", err)
	}
	rec.ListSeq, rec.UpdatedAt = seq, s.clock.Now()
	if err := s.repo.Save(ctx, rec); err != nil {
		return contract.Session{}, fmt.Errorf("save agent session summary: %w", err)
	}
	out := sessionSummary(rec, rt)
	s.tx.AfterCommit(ctx, func(postCtx context.Context) {
		s.publisher.PublishSessionUpdated(postCtx, seq, &out)
	})
	return out, nil
}

func excerpt(text string, limit int) string {
	runes := []rune(strings.Join(strings.Fields(text), " "))
	return string(runes[:min(limit, len(runes))])
}
