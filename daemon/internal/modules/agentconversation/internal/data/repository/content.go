package repository

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// InsertEvent appends one session event.
func (r *Repo) InsertEvent(ctx context.Context, sessionID string, ev *contract.Event) error {
	if err := r.q(ctx).InsertEvent(ctx, db.InsertEventParams{
		SessionID: sessionID, Seq: ev.Seq, TurnID: null(ev.TurnID), ItemID: null(ev.ItemID),
		Type: ev.Type, Payload: string(ev.Payload), CreatedAt: ev.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert event: %w", err)
	}
	return nil
}

// Item reads one item snapshot.
func (r *Repo) Item(ctx context.Context, sessionID, itemID string) (conversation.ItemRow, bool, error) {
	row, err := r.q(ctx).GetItem(ctx, db.GetItemParams{SessionID: sessionID, ItemID: itemID})
	ok, err := found("item", err)
	if !ok {
		return conversation.ItemRow{}, false, err
	}
	return conversation.ItemRow{
		ItemID: row.ItemID, TurnID: row.TurnID, Seq: row.Seq, Kind: contract.ItemKind(row.Kind),
		Status: contract.ItemStatus(row.Status), Payload: row.Payload, UpdatedAt: row.UpdatedAt,
	}, true, nil
}

// UpsertItem stores an item snapshot, keeping the first seq, turn and kind.
func (r *Repo) UpsertItem(ctx context.Context, sessionID string, it *conversation.ItemRow) error {
	if err := r.q(ctx).UpsertItem(ctx, db.UpsertItemParams{
		SessionID: sessionID, ItemID: it.ItemID, TurnID: it.TurnID, Seq: it.Seq, Kind: string(it.Kind),
		Status: string(it.Status), Payload: it.Payload, UpdatedAt: it.UpdatedAt,
	}); err != nil {
		return fmt.Errorf("upsert item: %w", err)
	}
	return nil
}

// InsertMessage stores a message and its files in order.
func (r *Repo) InsertMessage(ctx context.Context, sessionID string, m *contract.Message) error {
	paths, err := json.Marshal(m.Paths)
	if err != nil {
		return fmt.Errorf("encode message paths: %w", err)
	}
	q := r.q(ctx)
	if err := q.InsertMessage(ctx, db.InsertMessageParams{
		ID: m.ID, SessionID: sessionID, TurnID: m.TurnID, Kind: m.Kind, Text: m.Text, Paths: string(paths),
		Steered: flag(m.Steered), SubmissionID: null(m.SubmissionID), Seq: m.Seq, CreatedAt: m.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert message: %w", err)
	}
	for position, file := range m.Files {
		if err := q.InsertMessageFile(ctx, db.InsertMessageFileParams{
			MessageID: m.ID, FileID: file.ID, Name: file.Name, Position: int64(position),
		}); err != nil {
			return fmt.Errorf("insert message file: %w", err)
		}
	}
	return nil
}

// RecentMessages lists message texts through a turn seq, newest first.
func (r *Repo) RecentMessages(ctx context.Context, sessionID string, throughTurnSeq, limit int64) ([]conversation.MessageLine, error) {
	rows, err := r.q(ctx).RecentMessages(ctx, db.RecentMessagesParams{SessionID: sessionID, ThroughTurnSeq: throughTurnSeq, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("select recent messages: %w", err)
	}
	out := make([]conversation.MessageLine, 0, len(rows))
	for _, row := range rows {
		out = append(out, conversation.MessageLine(row))
	}
	return out, nil
}

// RecentAssistantTexts lists completed assistant_text items through a turn seq, newest first.
func (r *Repo) RecentAssistantTexts(ctx context.Context, sessionID string, throughTurnSeq, limit int64) ([]conversation.ItemLine, error) {
	rows, err := r.q(ctx).RecentAssistantTexts(ctx, db.RecentAssistantTextsParams{SessionID: sessionID, ThroughTurnSeq: throughTurnSeq, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("select recent assistant texts: %w", err)
	}
	out := make([]conversation.ItemLine, 0, len(rows))
	for _, row := range rows {
		out = append(out, conversation.ItemLine(row))
	}
	return out, nil
}
