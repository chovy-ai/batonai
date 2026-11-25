package runtime

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

type summariesPush struct {
	Type          string                  `json:"type"`
	ListSeq       int64                   `json:"list_seq"`
	Conversations []contract.Conversation `json:"conversations"`
}

type deletedPush struct {
	Type           string `json:"type"`
	ListSeq        int64  `json:"list_seq"`
	ConversationID string `json:"conversation_id"`
}

type eventsPush struct {
	Type           string           `json:"type"`
	ConversationID string           `json:"conversation_id"`
	FromSeq        int64            `json:"from_seq,omitempty"`
	ToSeq          int64            `json:"to_seq"`
	Events         []contract.Event `json:"events,omitempty"`
}

// Publisher pushes committed conversation changes to stream subscribers.
type Publisher struct {
	stream stream.Hub
	logger *slog.Logger
}

var _ conversation.Publisher = (*Publisher)(nil)

// NewPublisher constructs a stream-backed conversation Publisher.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	return &Publisher{stream: hub, logger: logger.With("module", "agentconversation")}
}

// PublishSummaries emits updated conversation summaries onto the list topic.
func (p *Publisher) PublishSummaries(ctx context.Context, listSeq int64, conversations []contract.Conversation) {
	p.publish(ctx, contract.TopicConversations, summariesPush{
		Type: contract.PushSummaries, ListSeq: listSeq, Conversations: conversations,
	})
}

// PublishDeleted emits a conversation deletion notice onto the list topic.
func (p *Publisher) PublishDeleted(ctx context.Context, listSeq int64, conversationID string) {
	p.publish(ctx, contract.TopicConversations, deletedPush{
		Type: contract.PushDeleted, ListSeq: listSeq, ConversationID: conversationID,
	})
}

// PublishEvents emits appended events on the conversation topic, falling back to a seq-only wakeup if oversized.
func (p *Publisher) PublishEvents(ctx context.Context, conversationID string, events []contract.Event) {
	if len(events) == 0 {
		return
	}
	push := eventsPush{
		Type:           contract.PushEvents,
		ConversationID: conversationID,
		FromSeq:        events[0].Seq,
		ToSeq:          events[len(events)-1].Seq,
		Events:         events,
	}
	data, err := json.Marshal(push)
	if err != nil {
		p.logger.ErrorContext(ctx, "encode conversation events push", "conversation_id", conversationID, "error", err)
	}
	if err != nil || len(data) > 256*1024 {
		push.FromSeq, push.Events = 0, nil
	}
	p.publish(ctx, "conversation/"+conversationID, push)
}

func (p *Publisher) publish(ctx context.Context, topic string, value any) {
	if err := p.stream.Publish(topic, value); err != nil {
		p.logger.WarnContext(ctx, "publish conversation change", "topic", topic, "error", err)
	}
}
