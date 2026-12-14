package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func eventOf(row *db.Event) contract.Event {
	return contract.Event{
		Seq: row.Seq, TurnID: row.TurnID.String, ItemID: row.ItemID.String, Type: row.Type,
		CreatedAt: instant(row.CreatedAt), Payload: json.RawMessage(row.Payload),
	}
}

func itemOf(row *db.TurnItem) conversation.ItemRow {
	return conversation.ItemRow{
		ItemID: row.ItemID, TurnID: row.TurnID, Seq: row.Seq, Kind: contract.ItemKind(row.Kind),
		Status: contract.ItemStatus(row.Status), Payload: row.Payload, UpdatedAt: row.UpdatedAt,
	}
}

func itemsOf(rows []db.TurnItem) []conversation.ItemRow {
	out := make([]conversation.ItemRow, 0, len(rows))
	for i := range rows {
		out = append(out, itemOf(&rows[i]))
	}
	return out
}

// Events lists events after a seq in seq order.
func (r *Repo) Events(ctx context.Context, sessionID string, afterSeq, limit int64) ([]contract.Event, error) {
	rows, err := r.q(ctx).ListEvents(ctx, db.ListEventsParams{SessionID: sessionID, Seq: afterSeq, Limit: limit})
	if err != nil {
		return nil, fmt.Errorf("select events: %w", err)
	}
	out := make([]contract.Event, 0, len(rows))
	for i := range rows {
		out = append(out, eventOf(&rows[i]))
	}
	return out, nil
}

// Event reads one event.
func (r *Repo) Event(ctx context.Context, sessionID string, seq int64) (contract.Event, bool, error) {
	row, err := r.q(ctx).GetEvent(ctx, db.GetEventParams{SessionID: sessionID, Seq: seq})
	ok, err := found("event", err)
	if !ok {
		return contract.Event{}, false, err
	}
	return eventOf(&row), true, nil
}

// FirstRetainedSeq is the oldest retained event seq other than the completion event.
func (r *Repo) FirstRetainedSeq(ctx context.Context, sessionID string) (int64, error) {
	seq, err := r.q(ctx).FirstRetainedSeq(ctx, sessionID)
	if err != nil {
		return 0, fmt.Errorf("select first retained event: %w", err)
	}
	return seq, nil
}

// PurgeEvents deletes events created before cutoff, except each session's completion event.
func (r *Repo) PurgeEvents(ctx context.Context, cutoff int64) (int64, error) {
	n, err := r.q(ctx).PurgeEvents(ctx, cutoff)
	if err != nil {
		return 0, fmt.Errorf("delete expired events: %w", err)
	}
	return n, nil
}

// TurnItems lists the items of the given turns in seq order.
func (r *Repo) TurnItems(ctx context.Context, sessionID string, turnIDs []string) ([]conversation.ItemRow, error) {
	if len(turnIDs) == 0 {
		return nil, nil
	}
	rows, err := r.q(ctx).ItemsOfTurns(ctx, db.ItemsOfTurnsParams{SessionID: sessionID, TurnIds: turnIDs})
	if err != nil {
		return nil, fmt.Errorf("select turn items: %w", err)
	}
	return itemsOf(rows), nil
}

// TurnSteps lists a turn's top-level steps after an item seq in seq order.
func (r *Repo) TurnSteps(ctx context.Context, sessionID, turnID string, afterSeq, limit int64) ([]conversation.ItemRow, error) {
	rows, err := r.q(ctx).TurnSteps(ctx, db.TurnStepsParams{SessionID: sessionID, TurnID: turnID, AfterSeq: afterSeq, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("select turn steps: %w", err)
	}
	return itemsOf(rows), nil
}

// LastAssistantText reads a turn's last non-empty assistant_text item.
func (r *Repo) LastAssistantText(ctx context.Context, sessionID, turnID string) (conversation.ItemRow, bool, error) {
	row, err := r.q(ctx).LastAssistantText(ctx, db.LastAssistantTextParams{SessionID: sessionID, TurnID: turnID})
	ok, err := found("last assistant text", err)
	if !ok {
		return conversation.ItemRow{}, false, err
	}
	return itemOf(&row), true, nil
}

// ResourceItems lists settled items with file changes or an image before a seq, newest first.
func (r *Repo) ResourceItems(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]conversation.ItemRow, error) {
	rows, err := r.q(ctx).ResourceItems(ctx, db.ResourceItemsParams{SessionID: sessionID, BeforeSeq: beforeSeq, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("select resource items: %w", err)
	}
	return itemsOf(rows), nil
}

// IncompleteChanges reports whether any settled item reported incomplete file changes.
func (r *Repo) IncompleteChanges(ctx context.Context, sessionID string) (bool, error) {
	incomplete, err := r.q(ctx).IncompleteChanges(ctx, sessionID)
	if err != nil {
		return false, fmt.Errorf("select incomplete changes: %w", err)
	}
	return incomplete, nil
}

// Messages lists the messages of the given turns in seq order with their files.
func (r *Repo) Messages(ctx context.Context, sessionID string, turnIDs []string) ([]contract.Message, error) {
	if len(turnIDs) == 0 {
		return nil, nil
	}
	q := r.q(ctx)
	rows, err := q.MessagesOfTurns(ctx, db.MessagesOfTurnsParams{SessionID: sessionID, TurnIds: turnIDs})
	if err != nil {
		return nil, fmt.Errorf("select turn messages: %w", err)
	}
	if len(rows) == 0 {
		return nil, nil
	}
	ids := make([]string, 0, len(rows))
	for i := range rows {
		ids = append(ids, rows[i].ID)
	}
	attachments, err := q.MessageAttachments(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("select message attachments: %w", err)
	}
	byMessage := map[string][]contract.Attachment{}
	for i := range attachments {
		byMessage[attachments[i].MessageID] = append(byMessage[attachments[i].MessageID], attachmentOf(&attachments[i]))
	}
	out := make([]contract.Message, 0, len(rows))
	for i := range rows {
		out = append(out, messageOf(&rows[i], byMessage[rows[i].ID]))
	}
	return out, nil
}

func messageOf(row *db.Message, attachments []contract.Attachment) contract.Message {
	if attachments == nil {
		attachments = []contract.Attachment{}
	}
	return contract.Message{
		ID: row.ID, TurnID: row.TurnID, Seq: row.Seq, SubmissionID: row.SubmissionID.String, Kind: row.Kind,
		Text: row.Text, Attachments: attachments, Steered: row.Steered != 0, CreatedAt: instant(row.CreatedAt),
	}
}

func attachmentOf(row *db.MessageAttachment) contract.Attachment {
	return contract.Attachment{ResourceID: row.ResourceID, Name: row.Name, MimeType: row.MimeType, Size: row.Size}
}

// FirstUserMessage reads the text of the first non-steered message.
func (r *Repo) FirstUserMessage(ctx context.Context, sessionID string) (string, bool, error) {
	row, err := r.q(ctx).FirstUserMessage(ctx, sessionID)
	ok, err := found("first user message", err)
	if !ok {
		return "", false, err
	}
	return row.Text, strings.TrimSpace(row.Text) != "", nil
}

// ResourceAttachments lists message attachments before a seq, newest message first.
func (r *Repo) ResourceAttachments(ctx context.Context, sessionID string, beforeSeq, limit int64) ([]conversation.ResourceAttachment, error) {
	rows, err := r.q(ctx).ResourceMessageAttachments(ctx, db.ResourceMessageAttachmentsParams{SessionID: sessionID, BeforeSeq: beforeSeq, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("select message attachments: %w", err)
	}
	out := make([]conversation.ResourceAttachment, 0, len(rows))
	for _, row := range rows {
		out = append(out, conversation.ResourceAttachment{
			Seq: row.Seq, TurnID: row.TurnID, MessageID: row.MessageID,
			Attachment: contract.Attachment{ResourceID: row.ResourceID, Name: row.Name, MimeType: row.MimeType, Size: row.Size},
		})
	}
	return out, nil
}

// InteractionsOfTurns lists the interactions of the given turns by creation time.
func (r *Repo) InteractionsOfTurns(ctx context.Context, sessionID string, turnIDs []string) ([]interaction.Record, error) {
	if len(turnIDs) == 0 {
		return nil, nil
	}
	rows, err := r.q(ctx).InteractionsOfTurns(ctx, db.InteractionsOfTurnsParams{SessionID: sessionID, TurnIds: turnIDs})
	if err != nil {
		return nil, fmt.Errorf("select turn interactions: %w", err)
	}
	return recordsOf(rows), nil
}

// ListInteractions lists a session's interactions by creation time, optionally pending only.
func (r *Repo) ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]interaction.Record, error) {
	rows, err := r.q(ctx).ListInteractions(ctx, db.ListInteractionsParams{SessionID: sessionID, PendingOnly: flag(pendingOnly)})
	if err != nil {
		return nil, fmt.Errorf("select interactions: %w", err)
	}
	return recordsOf(rows), nil
}
