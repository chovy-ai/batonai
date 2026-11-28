package queue

import (
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// replaceQueued runs inside the revision-checked conversation transaction. Wake nodes are read-only.
// The original receipt, creation time and ordering slot survive edits; submission.updated precedes queue.updated.
func (q *SubmissionQueue) replaceQueued(u *conversation.ChangeUnit, id, text string) error {
	if u.Row.Archived {
		return contract.ErrArchived
	}
	row, err := q.QueuedSubmission(u, id)
	if err != nil {
		return err
	}
	original, err := decodeItem(row.Item)
	if err != nil {
		return fmt.Errorf("read queued content for replacement: %w", err)
	}
	if original.Kind != "" {
		return contract.ErrInvalidItem
	}
	item, err := DecodeUserItem(text)
	if err != nil {
		return err
	}
	if err := q.retainFiles(u, &item); err != nil {
		return err
	}
	encoded, err := conversation.EncodeJSON(item)
	if err != nil {
		return fmt.Errorf("encode replacement content: %w", err)
	}
	if err := q.repo.SaveQueuedItem(u.Ctx, u.Row.ID, row.ID, encoded); err != nil {
		return fmt.Errorf("replace queued content: %w", err)
	}
	row.Item = encoded
	if err := emitSubmission(u, &row); err != nil {
		return err
	}
	return q.queueChanged(u)
}
