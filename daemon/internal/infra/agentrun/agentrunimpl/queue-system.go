package agentrunimpl

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
)

func systemQueuedItem(raw string) bool {
	var item queuedInput
	return json.Unmarshal([]byte(raw), &item) == nil && item.Kind == string(agentrun.SessionDelegation)
}

func userQueuedItem(raw string) error {
	var item queuedInput
	if err := json.Unmarshal([]byte(raw), &item); err != nil {
		return fmt.Errorf("decode queued item: %w: %w", agentrun.ErrInvalid, err)
	}
	if item.Kind != "" {
		return agentrun.ErrInvalid
	}
	return nil
}

// AmendSubmission changes only a still-queued system message; its private context is never emitted.
func (s *Sessions) AmendSubmission(ctx context.Context, id, submissionID string, item json.RawMessage, privateContext string) (bool, error) {
	if !systemQueuedItem(string(item)) {
		return false, agentrun.ErrInvalid
	}
	var amended bool
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		row, err := q.tx.q.GetSubmission(q.tx.ctx, db.GetSubmissionParams{SessionID: id, ID: submissionID})
		if isMissing(err) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read system submission: %w", err)
		}
		if !systemQueuedItem(row.Item) {
			return agentrun.ErrInvalid
		}
		if row.Status != agentrun.SubmissionQueued {
			return nil
		}
		row.Item, err = s.normalizeQueued(q.tx, item)
		if err != nil {
			return err
		}
		row.Context = privateContext
		count, err := q.tx.q.AmendQueuedSystemItem(q.tx.ctx, db.AmendQueuedSystemItemParams{SessionID: id, ID: submissionID, Item: row.Item, Context: row.Context})
		if err != nil {
			return fmt.Errorf("amend system submission: %w", err)
		}
		amended = count == 1
		if !amended {
			return nil
		}
		q.tx.notify = true
		if err := q.emit(&row); err != nil {
			return err
		}
		return q.changed()
	})
	return amended, err
}

// WithdrawSubmission retracts only a still-queued system message and notifies its owner.
func (s *Sessions) WithdrawSubmission(ctx context.Context, id, submissionID string) (bool, error) {
	var withdrawn bool
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		row, err := q.tx.q.GetSubmission(q.tx.ctx, db.GetSubmissionParams{SessionID: id, ID: submissionID})
		if isMissing(err) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read system submission: %w", err)
		}
		if !systemQueuedItem(row.Item) {
			return agentrun.ErrInvalid
		}
		if row.Status != agentrun.SubmissionQueued {
			return nil
		}
		row.Status = agentrun.SubmissionRemoved
		if err := q.saveSubmission(&row); err != nil {
			return err
		}
		q.tx.notify, withdrawn = true, true
		return q.changed()
	})
	return withdrawn, err
}
