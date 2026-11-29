package agentrunimpl

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"

	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// The write transaction serializes admission. Exclude this session because its
// completed turn may still be present in the stored row until change commits.
func (s *Sessions) queueSlotAvailable(q *queueChange) (bool, error) {
	running, err := q.tx.q.CountOtherRunningSessions(q.tx.ctx, q.row.SessionID)
	if err != nil {
		return false, fmt.Errorf("count running sessions: %w", err)
	}
	return running < int64(s.maxRunningTurns), nil
}

func (s *Sessions) refillAfterCommit(tx *change) {
	parent := trace.Parent(tx.ctx)
	s.store.AfterCommit(tx.ctx, func() {
		s.enqueueWithParent(parent, "queue-capacity", s.refillQueues)
	})
}

// Refill is best-effort per owner: a failing owner must not prevent another
// ready queue from taking a free slot. Each failure remains in diagnostics.
func (s *Sessions) refillQueues(ctx context.Context) error {
	ids, err := s.queries(ctx).ReadyQueues(ctx)
	if err != nil {
		return fmt.Errorf("list queues waiting for capacity: %w", err)
	}
	for _, id := range ids {
		err := s.change(ctx, id, true, func(tx *change) error {
			if s.preparer(tx.row.OwnerKind) == nil {
				return nil
			}
			q, err := s.readQueue(tx)
			if err != nil {
				return err
			}
			if q.row.PriorityTarget.Valid {
				return nil
			}
			if err := s.dispatchNext(q); err != nil {
				return err
			}
			tx.followup = q.followup
			return nil
		})
		if err != nil {
			s.logger.ErrorContext(ctx, "dispatch queue waiting for capacity", "session_id", id, "error", err)
		}
	}
	return nil
}

// Preserve a selected send-now message at the head if another sender took the slot.
func (q *queueChange) deferPriority(id string) error {
	rows, err := q.tx.q.QueuedSubmissions(q.tx.ctx, q.row.SessionID)
	if err != nil {
		return fmt.Errorf("read priority queue order: %w", err)
	}
	ids := []string{id}
	for i := range rows {
		row := &rows[i]
		if row.ID != id {
			ids = append(ids, row.ID)
		}
	}
	if err := q.reorder(ids); err != nil {
		return err
	}
	if !q.row.PriorityTarget.Valid {
		return nil
	}
	resume := q.row.PriorityResume != 0
	q.clearPriority()
	if resume {
		q.clearPause()
	}
	return q.changed()
}

func (s *Sessions) admitQueued(q *queueChange, id string, trigger agentrun.TurnTrigger, resumes bool) (bool, error) {
	if resumes {
		return true, nil
	}
	available, err := s.queueSlotAvailable(q)
	if err != nil || available {
		return available, err
	}
	if trigger == agentrun.TurnTriggerPriority {
		return false, q.deferPriority(id)
	}
	return false, nil
}
