package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// ConversationRepo persists conversation rows, list sequence counters, and creation receipts.
type ConversationRepo struct {
	store store.Store
}

var _ conversation.Repo = (*ConversationRepo)(nil)

// NewConversationRepo constructs a ConversationRepo backed by storage.
func NewConversationRepo(storage store.Store) *ConversationRepo {
	return &ConversationRepo{store: storage}
}

// GetConversation reads one conversation row or returns contract.ErrNotFound.
func (r *ConversationRepo) GetConversation(ctx context.Context, id string) (conversation.Record, error) {
	row, err := r.q(ctx).GetConversation(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return conversation.Record{}, fmt.Errorf("get conversation: %w: %w", contract.ErrNotFound.With("conversation_id", id), err)
	}
	if err != nil {
		return conversation.Record{}, fmt.Errorf("get conversation: %w", err)
	}
	return toConversationRecord(&row), nil
}

// ListConversations lists all conversations whose list_seq exceeds afterListSeq.
func (r *ConversationRepo) ListConversations(ctx context.Context, afterListSeq int64) ([]conversation.Record, error) {
	rows, err := r.q(ctx).ListConversations(ctx, afterListSeq)
	if err != nil {
		return nil, fmt.Errorf("list conversations: %w", err)
	}
	return toConversationRecords(rows), nil
}

// ConversationsWithQueue returns all conversations with a non-empty submission queue.
func (r *ConversationRepo) ConversationsWithQueue(ctx context.Context) ([]conversation.Record, error) {
	rows, err := r.q(ctx).ConversationsWithQueue(ctx)
	if err != nil {
		return nil, fmt.Errorf("list queued conversations: %w", err)
	}
	return toConversationRecords(rows), nil
}

// InsertConversation inserts a new main conversation row.
func (r *ConversationRepo) InsertConversation(ctx context.Context, id, sessionID string, now int64) error {
	if err := r.q(ctx).InsertConversation(ctx, InsertConversationParams{
		ID: id, SessionID: sessionID, CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		return fmt.Errorf("insert conversation: %w", err)
	}
	return nil
}

// InsertSideConversation inserts a new side conversation row with its lineage snapshot.
func (r *ConversationRepo) InsertSideConversation(ctx context.Context, id, sessionID string, now int64, side *conversation.SideCreation) error {
	if err := r.q(ctx).InsertSideConversation(ctx, InsertSideConversationParams{
		ID: id, SessionID: sessionID, Title: side.Title, CreatedAt: now, UpdatedAt: now,
		SideSourceID: nullString(side.Source.SourceID), SideSourceTurnID: nullString(side.Source.SourceTurnID),
		SideQuote: nullString(side.Source.Quote), SideContext: nullString(side.History),
	}); err != nil {
		return fmt.Errorf("insert side conversation: %w", err)
	}
	return nil
}

// InsertForkConversation inserts a forked conversation row with its source lineage.
func (r *ConversationRepo) InsertForkConversation(ctx context.Context, id, sessionID, title, lastPreview string, now int64, source contract.ForkLineage) error {
	if err := r.q(ctx).InsertForkConversation(ctx, InsertForkConversationParams{
		ID: id, SessionID: sessionID, Title: title, LastMessagePreview: lastPreview,
		CreatedAt: now, UpdatedAt: now,
		ForkSourceID: nullString(source.SourceID), ForkSourceTurnID: nullString(source.SourceTurnID),
	}); err != nil {
		return fmt.Errorf("insert fork conversation: %w", err)
	}
	return nil
}

// InsertImportedConversation inserts a conversation imported from native provider history.
func (r *ConversationRepo) InsertImportedConversation(ctx context.Context, id, sessionID, title, lastPreview string, createdAt, updatedAt int64, projectID string) error {
	if err := r.q(ctx).InsertImportedConversation(ctx, InsertImportedConversationParams{
		ID: id, SessionID: sessionID, Title: title, LastMessagePreview: lastPreview,
		CreatedAt: createdAt, UpdatedAt: updatedAt, ProjectID: nullString(projectID),
	}); err != nil {
		return fmt.Errorf("insert imported conversation: %w", err)
	}
	return nil
}

// InsertChildConversation inserts a delegated child conversation linked to parentID.
func (r *ConversationRepo) InsertChildConversation(ctx context.Context, id, sessionID, title, titleState, parentID string, now int64) error {
	if err := r.q(ctx).InsertChildConversation(ctx, InsertChildConversationParams{
		ID: id, SessionID: sessionID, Title: title, TitleState: titleState,
		ParentConversationID: nullString(parentID), CreatedAt: now, UpdatedAt: now,
	}); err != nil {
		return fmt.Errorf("insert child conversation: %w", err)
	}
	return nil
}

// SaveConversation writes mutable fields of row back to SQLite.
func (r *ConversationRepo) SaveConversation(ctx context.Context, row *conversation.Record) error {
	if err := r.q(ctx).SaveConversation(ctx, SaveConversationParams{
		ID: row.ID, Title: row.Title, TitleState: row.TitleState,
		Archived: flag(row.Archived), Pinned: flag(row.Pinned),
		QueueRevision: row.QueueRevision, QueuePaused: flag(row.QueuePaused),
		QueueErrorCode: nullInt(row.QueueErrorCode, row.HasQueueError),
		QueueErrorMsg:  nullString(row.QueueErrorMsg),
		ListSeq:        row.ListSeq, LastMessagePreview: row.LastMessagePreview,
		QueueCount: row.QueueCount, UpdatedAt: row.UpdatedAt,
		LastTurnSentAt:      nullInt(row.LastTurnSentAt, row.HasLastTurnSentAt),
		CompletedTurnID:     nullString(row.CompletedTurnID),
		CompletionSeq:       row.CompletionSeq,
		ReadCompletionSeq:   row.ReadCompletionSeq,
		QueuePriorityTarget: nullString(row.QueuePriorityTarget),
		QueuePriorityTurn:   nullString(row.QueuePriorityTurn),
		QueuePriorityReady:  flag(row.QueuePriorityReady),
		QueuePriorityResume: flag(row.QueuePriorityResume),
	}); err != nil {
		return fmt.Errorf("save conversation: %w", err)
	}
	return nil
}

// DeleteConversation deletes the conversation row by ID.
func (r *ConversationRepo) DeleteConversation(ctx context.Context, id string) error {
	if err := r.q(ctx).DeleteConversation(ctx, id); err != nil {
		return fmt.Errorf("delete conversation: %w", err)
	}
	return nil
}

// NextListSeq atomically increments and returns the conversation list sequence counter.
func (r *ConversationRepo) NextListSeq(ctx context.Context) (int64, error) {
	seq, err := r.q(ctx).NextListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("next list seq: %w", err)
	}
	return seq, nil
}

// ListSeq reads the current conversation list sequence counter.
func (r *ConversationRepo) ListSeq(ctx context.Context) (int64, error) {
	seq, err := r.q(ctx).ListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("read list seq: %w", err)
	}
	return seq, nil
}

// RecordConversationCreation inserts a client request receipt for idempotent creation.
func (r *ConversationRepo) RecordConversationCreation(ctx context.Context, receipt conversation.CreationReceipt) error {
	if err := r.q(ctx).RecordConversationCreation(ctx, RecordConversationCreationParams{
		ClientRequestID: receipt.ClientRequestID, ConversationID: receipt.ConversationID, RequestFingerprint: receipt.RequestFingerprint,
	}); err != nil {
		return fmt.Errorf("record conversation creation: %w", err)
	}
	return nil
}

// ConversationCreation looks up a client request receipt by ID.
func (r *ConversationRepo) ConversationCreation(ctx context.Context, clientRequestID string) (conversation.CreationReceipt, bool, error) {
	row, err := r.q(ctx).ConversationCreation(ctx, clientRequestID)
	if errors.Is(err, sql.ErrNoRows) {
		return conversation.CreationReceipt{}, false, nil
	}
	if err != nil {
		return conversation.CreationReceipt{}, false, fmt.Errorf("read conversation creation: %w", err)
	}
	return conversation.CreationReceipt{
		ClientRequestID:    row.ClientRequestID,
		ConversationID:     row.ConversationID,
		RequestFingerprint: row.RequestFingerprint,
	}, true, nil
}

// ChildConversations returns all delegated children of parentID ordered by creation time.
func (r *ConversationRepo) ChildConversations(ctx context.Context, parentID string) ([]conversation.Record, error) {
	rows, err := r.q(ctx).ChildConversations(ctx, nullString(parentID))
	if err != nil {
		return nil, fmt.Errorf("list child conversations: %w", err)
	}
	return toConversationRecords(rows), nil
}

func (r *ConversationRepo) q(ctx context.Context) *Queries { return New(r.store.DB(ctx)) }

func toConversationRecords(rows []Conversation) []conversation.Record {
	out := make([]conversation.Record, 0, len(rows))
	for i := range rows {
		out = append(out, toConversationRecord(&rows[i]))
	}
	return out
}

func toConversationRecord(row *Conversation) conversation.Record {
	return conversation.Record{
		ID:                   row.ID,
		SessionID:            row.SessionID,
		Kind:                 row.Kind,
		Title:                row.Title,
		TitleState:           row.TitleState,
		Archived:             row.Archived != 0,
		Pinned:               row.Pinned != 0,
		QueueRevision:        row.QueueRevision,
		QueuePaused:          row.QueuePaused != 0,
		QueueErrorCode:       row.QueueErrorCode.Int64,
		HasQueueError:        row.QueueErrorCode.Valid,
		QueueErrorMsg:        row.QueueErrorMsg.String,
		ListSeq:              row.ListSeq,
		LastMessagePreview:   row.LastMessagePreview,
		QueueCount:           row.QueueCount,
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		LastTurnSentAt:       row.LastTurnSentAt.Int64,
		HasLastTurnSentAt:    row.LastTurnSentAt.Valid,
		CompletedTurnID:      row.CompletedTurnID.String,
		CompletionSeq:        row.CompletionSeq,
		ReadCompletionSeq:    row.ReadCompletionSeq,
		SideSourceID:         row.SideSourceID.String,
		SideSourceTurnID:     row.SideSourceTurnID.String,
		SideQuote:            row.SideQuote.String,
		SideContext:          row.SideContext.String,
		ForkSourceID:         row.ForkSourceID.String,
		ForkSourceTurnID:     row.ForkSourceTurnID.String,
		ProjectID:            row.ProjectID.String,
		ParentConversationID: row.ParentConversationID.String,
		QueuePriorityTarget:  row.QueuePriorityTarget.String,
		QueuePriorityTurn:    row.QueuePriorityTurn.String,
		QueuePriorityReady:   row.QueuePriorityReady != 0,
		QueuePriorityResume:  row.QueuePriorityResume != 0,
	}
}
