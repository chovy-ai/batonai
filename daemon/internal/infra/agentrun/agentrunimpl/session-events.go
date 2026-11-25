package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
)

func (tx *change) event(turn *db.Turn, itemID, typ string, final bool, payload any) error {
	text, err := encode(payload)
	if err != nil {
		return err
	}
	tx.row.LastSeq++
	row := db.Event{
		SessionID: tx.row.ID, Seq: tx.row.LastSeq, ItemID: stringValue(itemID),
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
		return fmt.Errorf("append session event: %w", err)
	}
	event, err := mapEvent(tx.ctx, tx.q, &row)
	if err != nil {
		return err
	}
	tx.events = append(tx.events, event)
	return nil
}

func mapEvent(ctx context.Context, q *db.Queries, row *db.Event) (agentrun.SessionEvent, error) {
	event := agentrun.SessionEvent{
		Seq: row.Seq, TurnID: row.TurnID.String, TurnSeq: row.TurnSeq.Int64,
		ItemID: row.ItemID.String, Type: row.Type, Final: row.Final != 0, CreatedAt: instant(row.CreatedAt),
		Payload: json.RawMessage(row.Payload),
	}
	if row.ItemID.Valid {
		first, err := q.FirstItemEvent(ctx, db.FirstItemEventParams{SessionID: row.SessionID, ItemID: row.ItemID})
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return agentrun.SessionEvent{}, fmt.Errorf("read first item event: %w", err)
		}
		if err == nil {
			event.FirstSeq, event.FirstAt = first.Seq, new(instant(first.CreatedAt))
		}
	}
	return event, nil
}

// Append records owner events on the same cursor as provider events.
func (s *Sessions) Append(ctx context.Context, id string, events []agentrun.AppendEvent) ([]agentrun.SessionEvent, error) {
	var written []agentrun.SessionEvent
	err := s.change(ctx, id, false, func(tx *change) error {
		for _, event := range events {
			if err := tx.event(nil, "", event.Type, true, event.Payload); err != nil {
				return err
			}
		}
		written = tx.events
		return nil
	})
	return written, err
}
