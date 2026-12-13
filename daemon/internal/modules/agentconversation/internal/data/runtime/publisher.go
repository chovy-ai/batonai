package runtime

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// MaxEventsPush bounds the JSON of one events push; a larger batch is pushed as its seq range
// only and the client catches up by cursor.
const MaxEventsPush = 256 * 1024

type summariesPush struct {
	Type          string                  `json:"type"`
	Conversations []contract.Conversation `json:"conversations"`
}

type deletedPush struct {
	Type           string `json:"type"`
	ConversationID string `json:"conversation_id"`
}

type eventsPush struct {
	Type           string           `json:"type"`
	ConversationID string           `json:"conversation_id"`
	FromSeq        int64            `json:"from_seq,omitempty"`
	ToSeq          int64            `json:"to_seq"`
	Events         []contract.Event `json:"events,omitempty"`
}

// deltaPush is a live item.delta. AfterSeq is the session's last committed seq when the delta
// arrived; deltas are never stored, so a client that reconnects rereads the item snapshot.
type deltaPush struct {
	Type           string              `json:"type"`
	ConversationID string              `json:"conversation_id"`
	AfterSeq       int64               `json:"after_seq"`
	ItemID         string              `json:"item_id"`
	Field          agentrun.DeltaField `json:"field"`
	Text           string              `json:"text"`
}

// Publisher pushes committed session changes. Publish failures (a closed hub) are logged; the
// change log lets clients catch up.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ conversation.Publisher = (*Publisher)(nil)

// NewPublisher builds a stream-backed publisher.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	return &Publisher{hub: hub, logger: logger.With("module", "agentconversation")}
}

// Summaries pushes changed main-session summaries on the list topic.
func (p *Publisher) Summaries(ctx context.Context, conversations []contract.Conversation) {
	if len(conversations) == 0 {
		return
	}
	p.publish(ctx, contract.TopicConversations, summariesPush{Type: contract.PushSummaries, Conversations: conversations})
}

// Deleted pushes the removal of a main session on the list topic.
func (p *Publisher) Deleted(ctx context.Context, conversationID string) {
	p.publish(ctx, contract.TopicConversations, deletedPush{Type: contract.PushDeleted, ConversationID: conversationID})
}

// Events pushes committed events on the session topic; a batch over MaxEventsPush becomes a
// seq-only push carrying to_seq.
func (p *Publisher) Events(ctx context.Context, sessionID string, events []contract.Event) {
	if len(events) == 0 {
		return
	}
	push := eventsPush{
		Type: contract.PushEvents, ConversationID: sessionID,
		FromSeq: events[0].Seq, ToSeq: events[len(events)-1].Seq, Events: events,
	}
	data, err := json.Marshal(push)
	if err != nil {
		p.logger.ErrorContext(ctx, "encode conversation events push", "conversation_id", sessionID, "error", err)
	}
	if err != nil || len(data) > MaxEventsPush {
		push.FromSeq, push.Events = 0, nil
	}
	p.publish(ctx, contract.TopicConversationPrefix+sessionID, push)
}

// Delta pushes a live, unstored item.delta on the session topic.
func (p *Publisher) Delta(ctx context.Context, sessionID string, afterSeq int64, delta *agentrun.Delta) {
	p.publish(ctx, contract.TopicConversationPrefix+sessionID, deltaPush{
		Type: contract.EventItemDelta, ConversationID: sessionID, AfterSeq: afterSeq,
		ItemID: delta.ID, Field: delta.Field, Text: delta.Text,
	})
}

func (p *Publisher) publish(ctx context.Context, topic string, value any) {
	if err := p.hub.Publish(topic, value); err != nil {
		p.logger.WarnContext(ctx, "publish conversation change", "topic", topic, "error", err)
	}
}
