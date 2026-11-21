package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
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

func (tx *change) event(turn *db.Turn, itemID, typ string, final bool, payload any) error {
	text, err := encode(payload)
	if err != nil {
		return err
	}
	tx.row.LastSeq++
	row := db.Event{
		ConversationID: tx.row.ID, Seq: tx.row.LastSeq, ItemID: stringValue(itemID),
		Type: typ, Final: flag(final), Payload: text, CreatedAt: tx.now,
	}
	if turn != nil {
		turn.LastTurnSeq++
		row.TurnID, row.TurnSeq = stringValue(turn.ID), intValue(turn.LastTurnSeq)
		if err := saveTurn(tx, turn); err != nil {
			return err
		}
	}
	if err := tx.q.InsertEvent(tx.ctx, db.InsertEventParams(row)); err != nil {
		return fmt.Errorf("append conversation event: %w", err)
	}
	event, err := mapEvent(tx.ctx, tx.q, &row)
	if err != nil {
		return err
	}
	tx.events = append(tx.events, event)
	return nil
}

func mapEvent(ctx context.Context, q *db.Queries, row *db.Event) (biz.Event, error) {
	event := biz.Event{
		Seq: row.Seq, TurnID: row.TurnID.String, TurnSeq: row.TurnSeq.Int64,
		ItemID: row.ItemID.String, Type: row.Type, Final: row.Final != 0, CreatedAt: instant(row.CreatedAt),
		Payload: json.RawMessage(row.Payload),
	}
	if row.ItemID.Valid {
		first, err := q.FirstItemEvent(ctx, db.FirstItemEventParams{ConversationID: row.ConversationID, ItemID: row.ItemID})
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return biz.Event{}, fmt.Errorf("read first item event: %w", err)
		}
		if err == nil {
			event.FirstSeq, event.FirstAt = first.Seq, new(instant(first.CreatedAt))
		}
	}
	return event, nil
}
