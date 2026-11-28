package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// SubmissionRepo persists submission queue items in SQLite.
type SubmissionRepo struct {
	store store.Store
}

var _ queue.Repo = (*SubmissionRepo)(nil)

// NewSubmissionRepo constructs a SubmissionRepo backed by storage.
func NewSubmissionRepo(storage store.Store) *SubmissionRepo {
	return &SubmissionRepo{store: storage}
}

// QueuedSubmissions returns all queued submissions for conversationID in queue order.
func (r *SubmissionRepo) QueuedSubmissions(ctx context.Context, conversationID string) ([]queue.SubmissionRecord, error) {
	rows, err := r.q(ctx).QueuedSubmissions(ctx, conversationID)
	if err != nil {
		return nil, fmt.Errorf("list queued submissions: %w", err)
	}
	out := make([]queue.SubmissionRecord, 0, len(rows))
	for i := range rows {
		out = append(out, toSubmissionRecord(&rows[i]))
	}
	return out, nil
}

// InsertSubmission inserts a new queued submission row.
func (r *SubmissionRepo) InsertSubmission(ctx context.Context, row *queue.SubmissionRecord) error {
	if err := r.q(ctx).InsertSubmission(ctx, InsertSubmissionParams{
		ID: row.ID, ConversationID: row.ConversationID, Position: row.Position,
		Item: row.Item, CreatedAt: row.CreatedAt,
		ClientRequestID:    nullString(row.ClientRequestID),
		RequestFingerprint: nullString(row.RequestFingerprint),
	}); err != nil {
		return fmt.Errorf("insert submission: %w", err)
	}
	return nil
}

// SubmissionForRequest looks up an existing submission by conversation and client request ID.
func (r *SubmissionRepo) SubmissionForRequest(ctx context.Context, conversationID, clientRequestID string) (queue.SubmissionRecord, bool, error) {
	row, err := r.q(ctx).SubmissionForRequest(ctx, SubmissionForRequestParams{
		ConversationID: conversationID, ClientRequestID: nullString(clientRequestID),
	})
	if errors.Is(err, sql.ErrNoRows) {
		return queue.SubmissionRecord{}, false, nil
	}
	if err != nil {
		return queue.SubmissionRecord{}, false, fmt.Errorf("read submission for request: %w", err)
	}
	return toSubmissionRecord(&row), true, nil
}

// GetSubmission reads a single submission belonging to conversationID.
func (r *SubmissionRepo) GetSubmission(ctx context.Context, conversationID, id string) (queue.SubmissionRecord, bool, error) {
	row, err := r.q(ctx).GetSubmission(ctx, GetSubmissionParams{ConversationID: conversationID, ID: id})
	if errors.Is(err, sql.ErrNoRows) {
		return queue.SubmissionRecord{}, false, nil
	}
	if err != nil {
		return queue.SubmissionRecord{}, false, fmt.Errorf("get submission: %w", err)
	}
	return toSubmissionRecord(&row), true, nil
}

// SaveSubmission updates the status and attached message ID of a submission.
func (r *SubmissionRepo) SaveSubmission(ctx context.Context, id, status, messageID string) error {
	if err := r.q(ctx).SaveSubmission(ctx, SaveSubmissionParams{
		ID: id, Status: status, MessageID: nullString(messageID),
	}); err != nil {
		return fmt.Errorf("save submission: %w", err)
	}
	return nil
}

// SetQueuedPosition updates the ordering position of a queued submission.
func (r *SubmissionRepo) SetQueuedPosition(ctx context.Context, conversationID, id string, position int64) error {
	if err := r.q(ctx).SetQueuedPosition(ctx, SetQueuedPositionParams{
		Position: position, ConversationID: conversationID, ID: id,
	}); err != nil {
		return fmt.Errorf("set queued position: %w", err)
	}
	return nil
}

// SaveQueuedItem replaces only the content of a still-waiting submission in the caller's transaction.
func (r *SubmissionRepo) SaveQueuedItem(ctx context.Context, conversationID, id, item string) error {
	count, err := r.q(ctx).SaveQueuedItem(ctx, SaveQueuedItemParams{
		Item: item, ConversationID: conversationID, ID: id,
	})
	if err != nil {
		return fmt.Errorf("save queued content: %w", err)
	}
	if count != 1 {
		return contract.ErrSubmissionNotQueued
	}
	return nil
}

func (r *SubmissionRepo) q(ctx context.Context) *Queries { return New(r.store.DB(ctx)) }

func toSubmissionRecord(row *Submission) queue.SubmissionRecord {
	return queue.SubmissionRecord{
		ID:                 row.ID,
		ConversationID:     row.ConversationID,
		Position:           row.Position,
		Item:               row.Item,
		Status:             row.Status,
		MessageID:          row.MessageID.String,
		CreatedAt:          row.CreatedAt,
		ClientRequestID:    row.ClientRequestID.String,
		RequestFingerprint: row.RequestFingerprint.String,
	}
}
