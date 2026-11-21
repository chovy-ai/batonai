package agentconversationimpl

import (
	"context"
	"encoding/json"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

type summariesPush struct {
	Type          string             `json:"type"`
	ListSeq       int64              `json:"list_seq"`
	Conversations []biz.Conversation `json:"conversations"`
}

type deletedPush struct {
	Type           string `json:"type"`
	ListSeq        int64  `json:"list_seq"`
	ConversationID string `json:"conversation_id"`
}

type eventsPush struct {
	Type           string      `json:"type"`
	ConversationID string      `json:"conversation_id"`
	FromSeq        int64       `json:"from_seq,omitempty"`
	ToSeq          int64       `json:"to_seq"`
	Events         []biz.Event `json:"events,omitempty"`
}

func topic(id string) string { return "conversation/" + id }

func (s *Service) publish(ctx context.Context, topic string, value any) {
	if err := s.stream.Publish(topic, value); err != nil {
		s.logger.WarnContext(ctx, "publish conversation change", "topic", topic, "error", err)
	}
}

func (s *Service) publishEvents(ctx context.Context, id string, events []biz.Event) {
	if len(events) == 0 {
		return
	}
	push := eventsPush{biz.PushEvents, id, events[0].Seq, events[len(events)-1].Seq, events}
	data, err := json.Marshal(push)
	if err != nil {
		s.logger.ErrorContext(ctx, "encode conversation events push", "conversation_id", id, "error", err)
	}
	if err != nil || len(data) > 256*1024 {
		push.FromSeq, push.Events = 0, nil
	}
	s.publish(ctx, topic(id), push)
}

func (tx *change) event(typ string, payload any) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode conversation event: %w", err)
	}
	written, err := tx.agents.Append(tx.ctx, tx.row.SessionID, []agentrun.AppendEvent{{Type: typ, Payload: data}})
	if err != nil {
		return fmt.Errorf("append conversation event: %w", err)
	}
	tx.events = append(tx.events, written...)
	return nil
}
