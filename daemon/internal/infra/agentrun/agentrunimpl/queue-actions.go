package agentrunimpl

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
)

// UpdateQueue atomically applies an action at the expected revision.
func (s *Sessions) UpdateQueue(ctx context.Context, id string, action *agentrun.QueueAction) (agentrun.QueueResult, error) {
	var out agentrun.QueueResult
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		if action == nil {
			return agentrun.ErrInvalid
		}
		if err := q.check(action.Revision); err != nil {
			return err
		}
		if err := s.applyQueueAction(q, action); err != nil {
			return err
		}
		content, err := q.content()
		out.Queue = content.Queue
		out.Events = q.tx.events
		out.Followup = q.followup
		return err
	})
	return out, err
}

func (s *Sessions) applyQueueAction(q *queueChange, action *agentrun.QueueAction) error {
	switch action.Type {
	case agentrun.QueuePause:
		return q.hold(nil)
	case agentrun.QueueResume:
		q.clearPause()
		if err := q.changed(); err != nil {
			return err
		}
		return s.dispatchNext(q)
	case agentrun.QueueRemove:
		_, err := q.remove(action.SubmissionID)
		return err
	case agentrun.QueueReplace:
		return s.replaceQueued(q, action)
	case agentrun.QueueReorder:
		return q.reorder(action.SubmissionIDs)
	case agentrun.QueueSendNow:
		return s.reservePriority(q, action)
	default:
		return agentrun.ErrInvalid
	}
}

func (q *queueChange) remove(id string) (db.AgentrunSubmission, error) {
	row, err := q.queued(id)
	if err != nil {
		return row, err
	}
	if err := userQueuedItem(row.Item); err != nil {
		return row, err
	}
	row.Status = agentrun.SubmissionRemoved
	if err := q.saveSubmission(&row); err != nil {
		return row, err
	}
	if q.row.QueuedCount == 1 && q.row.ErrorCode.Valid {
		q.clearPause()
	}
	return row, q.changed()
}

// TakeQueued removes a queued submission and returns its unmodified content for its next owner.
func (s *Sessions) TakeQueued(ctx context.Context, id, submissionID string, revision int64) (agentrun.TakeResult, error) {
	var out agentrun.TakeResult
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		if err := q.check(revision); err != nil {
			return err
		}
		row, err := q.remove(submissionID)
		if err != nil {
			return err
		}
		out.Submission = submissionResource(&row)
		content, err := q.content()
		out.Queue = content.Queue
		out.Events = q.tx.events
		return err
	})
	return out, err
}

func (s *Sessions) replaceQueued(q *queueChange, action *agentrun.QueueAction) error {
	row, err := q.queued(action.SubmissionID)
	if err != nil {
		return err
	}
	var item queuedInput
	if err := json.Unmarshal([]byte(row.Item), &item); err != nil {
		return fmt.Errorf("decode replacement target: %w", err)
	}
	if item.Kind != "" {
		return agentrun.ErrInvalid
	}
	if err := userQueuedItem(action.Item); err != nil {
		return err
	}
	row.Item, err = s.normalizeQueued(q.tx, json.RawMessage(action.Item))
	if err != nil {
		return err
	}
	count, err := q.tx.q.SaveQueuedItem(q.tx.ctx, db.SaveQueuedItemParams{SessionID: q.row.SessionID, ID: row.ID, Item: row.Item})
	if err != nil {
		return fmt.Errorf("replace queued input: %w", err)
	}
	if count != 1 {
		return agentrun.ErrSubmissionNotQueued
	}
	if err := q.emit(&row); err != nil {
		return err
	}
	return q.changed()
}

func (q *queueChange) reorder(ids []string) error {
	if int64(len(ids)) != q.row.QueuedCount {
		return agentrun.ErrQueueRevisionMismatch
	}
	rows, err := q.tx.q.QueuedSubmissions(q.tx.ctx, q.row.SessionID)
	if err != nil {
		return fmt.Errorf("read queue order: %w", err)
	}
	positions := make(map[string]int, len(rows))
	for i := range rows {
		positions[rows[i].ID] = i
	}
	same := true
	for i, id := range ids {
		position, found := positions[id]
		if !found {
			return agentrun.ErrQueueRevisionMismatch
		}
		delete(positions, id)
		same = same && i == position
	}
	if same {
		return nil
	}
	for i, id := range ids {
		if err := q.tx.q.SetQueuedPosition(q.tx.ctx, db.SetQueuedPositionParams{SessionID: q.row.SessionID, ID: id, Position: int64(i)}); err != nil {
			return fmt.Errorf("save queue position: %w", err)
		}
	}
	return q.changed()
}
