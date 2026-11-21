package agentimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
)

var _ agentrun.Observer = (*Service)(nil)

// OnEvents updates the owning session summary in the provider callback's transaction.
func (s *Service) OnEvents(ctx context.Context, runtime *agentrun.Session, events []agentrun.SessionEvent) error {
	row, err := s.queries(ctx).GetAgentSessionByID(ctx, runtime.Owner.ID)
	if err != nil {
		return fmt.Errorf("read agent session for runtime events: %w", err)
	}
	return s.recordEvents(ctx, &row, runtime, events, false)
}

func (s *Service) recordEvents(ctx context.Context, row *db.AgentSession, runtime *agentrun.Session, events []agentrun.SessionEvent, update bool) error {
	for i := range events {
		event := &events[i]
		switch event.Type {
		case agentrun.EventMessageCreated:
			var message agentrun.Message
			if err := json.Unmarshal(event.Payload, &message); err != nil {
				return fmt.Errorf("decode agent session message: %w", err)
			}
			row.LastMessagePreview = excerpt(message.Text, 160)
			update = true
		case string(agentrun.EventTurnCompleted), string(agentrun.EventInteractionRequested), string(agentrun.EventInteractionResolved):
			update = true
		}
	}
	if len(events) > 0 {
		s.store.AfterCommit(ctx, func() {
			s.publish(ctx, "agent-session:"+row.ID, sessionEvents{Type: agent.PushAgentSessionEvents, ID: row.ID, Events: events})
		})
	}
	if update {
		_, err := s.saveSession(ctx, row, runtime)
		return err
	}
	return nil
}

func (s *Service) saveSession(ctx context.Context, row *db.AgentSession, runtime *agentrun.Session) (agent.Session, error) {
	q := s.queries(ctx)
	seq, err := q.NextAgentSessionListSeq(ctx)
	if err != nil {
		return agent.Session{}, fmt.Errorf("allocate agent session list sequence: %w", err)
	}
	row.ListSeq, row.UpdatedAt = seq, s.clock.Now().UnixMilli()
	if err := q.SaveAgentSession(ctx, db.SaveAgentSessionParams{
		ID: row.ID, Title: row.Title, Archived: row.Archived, LastMessagePreview: row.LastMessagePreview,
		UpdatedAt: row.UpdatedAt, ListSeq: row.ListSeq,
	}); err != nil {
		return agent.Session{}, fmt.Errorf("save agent session summary: %w", err)
	}
	out := sessionSummary(row, runtime)
	s.store.AfterCommit(ctx, func() {
		s.publish(ctx, agent.TopicAgentSessions, sessionSummaries{Type: agent.PushAgentSessions, ListSeq: seq, Sessions: []agent.Session{out}})
	})
	return out, nil
}

type sessionEvents struct {
	Type   string                  `json:"type"`
	ID     string                  `json:"agent_session_id"`
	Events []agentrun.SessionEvent `json:"events"`
}

type sessionSummaries struct {
	Type     string          `json:"type"`
	ListSeq  int64           `json:"list_seq"`
	Sessions []agent.Session `json:"sessions"`
}

func (s *Service) publish(ctx context.Context, topic string, value any) {
	if err := s.stream.Publish(topic, value); err != nil {
		s.logger.WarnContext(ctx, "publish agent session change", "topic", topic, "error", err)
	}
}

func excerpt(text string, limit int) string {
	runes := []rune(strings.Join(strings.Fields(text), " "))
	return string(runes[:min(limit, len(runes))])
}

// Starting recovers runtime sessions owned by the agent module.
func (s *Service) Starting(ctx context.Context) error {
	sessions, err := s.runtime.ListRecoverable(ctx, ownerKind)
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

func (s *Service) recoverSession(ctx context.Context, runtime *agentrun.Session) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		events, err := s.runtime.Recover(ctx, runtime.ID)
		if err != nil {
			return fmt.Errorf("recover agent runtime session: %w", err)
		}
		if len(events) == 0 {
			return nil
		}
		updated, err := s.runtime.Get(ctx, runtime.ID)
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
