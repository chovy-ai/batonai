package runtime

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
)

// Publisher delivers post-commit agent session notifications over stream.Hub.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ bizsession.EventPublisher = (*Publisher)(nil)

// NewPublisher constructs an EventPublisher backed by stream.Hub.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	return &Publisher{hub: hub, logger: logger.With("module", "agent")}
}

// PublishSessionEvents publishes committed session events to the session's topic.
func (p *Publisher) PublishSessionEvents(ctx context.Context, sessionID string, events []contract.SessionEvent) {
	if len(events) == 0 {
		return
	}
	push := sessionEventsMessage{Type: contract.PushAgentSessionEvents, ID: sessionID, Events: events, FromSeq: events[0].Seq, ToSeq: events[len(events)-1].Seq}
	data, err := json.Marshal(push)
	if err != nil {
		p.logger.ErrorContext(ctx, "encode agent session events", "error", err)
	}
	if err != nil || len(data) > 256*1024 {
		push.FromSeq = 0
		push.Events = nil
	}
	p.publish(ctx, "agent-session:"+sessionID, push)
}

// PublishSessionUpdated publishes a committed summary change to the agent sessions topic.
func (p *Publisher) PublishSessionUpdated(ctx context.Context, listSeq int64, session *contract.Session) {
	p.publish(ctx, contract.TopicAgentSessions, sessionSummariesMessage{
		Type: contract.PushAgentSessions, ListSeq: listSeq, Sessions: []contract.Session{*session},
	})
}

// PublishSessionDeleted publishes a committed deletion event to the agent sessions topic.
func (p *Publisher) PublishSessionDeleted(ctx context.Context, agentID, sessionID string, listSeq int64) {
	p.publish(ctx, contract.TopicAgentSessions, deletedSessionMessage{
		Type: contract.PushAgentSessionDeleted, AgentID: agentID, ID: sessionID, ListSeq: listSeq,
	})
}

func (p *Publisher) publish(ctx context.Context, topic string, value any) {
	if err := p.hub.Publish(topic, value); err != nil {
		p.logger.WarnContext(ctx, "publish agent session change", "topic", topic, "error", err)
	}
}

type sessionEventsMessage struct {
	FromSeq int64                   `json:"from_seq,omitempty"`
	ToSeq   int64                   `json:"to_seq"`
	Type    string                  `json:"type"`
	ID      string                  `json:"agent_session_id"`
	Events  []contract.SessionEvent `json:"events,omitempty"`
}

type sessionSummariesMessage struct {
	Type     string             `json:"type"`
	ListSeq  int64              `json:"list_seq"`
	Sessions []contract.Session `json:"sessions"`
}

type deletedSessionMessage struct {
	Type    string `json:"type"`
	AgentID string `json:"agent_id"`
	ID      string `json:"agent_session_id"`
	ListSeq int64  `json:"list_seq"`
}
