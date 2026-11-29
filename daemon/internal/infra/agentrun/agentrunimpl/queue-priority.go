package agentrunimpl

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func (s *Sessions) reservePriority(q *queueChange, action *agentrun.QueueAction) error {
	row, err := q.queued(action.SubmissionID)
	if err != nil {
		return err
	}
	if err := userQueuedItem(row.Item); err != nil {
		return err
	}
	if q.tx.row.ActiveTurnID.String != action.ExpectedTurnID {
		return agentrun.ErrNoRunningTurn
	}
	if !q.tx.row.ActiveTurnID.Valid {
		_, err := s.dispatchQueued(q, &row, agentrun.TurnTriggerPriority, nil)
		return err
	}
	id, turnID, target := q.row.SessionID, action.ExpectedTurnID, action.SubmissionID
	deliver, err := s.Interrupt(q.tx.ctx, id, turnID)
	if err != nil {
		return fmt.Errorf("reserve queue interrupt: %w", err)
	}
	q.row.PriorityResume = flag(q.row.Paused == 0)
	q.row.Paused = 1
	q.row.PriorityTarget, q.row.PriorityTurn = stringValue(target), stringValue(turnID)
	if err := q.changed(); err != nil {
		return err
	}
	q.followup = func(ctx context.Context) error {
		deliveryErr := deliver(ctx)
		finishErr := s.acknowledgePriority(context.WithoutCancel(ctx), id, target, turnID, deliveryErr)
		if deliveryErr != nil {
			return errors.Join(fmt.Errorf("deliver priority interrupt: %w", deliveryErr), finishErr)
		}
		return finishErr
	}
	return nil
}

func (s *Sessions) acknowledgePriority(ctx context.Context, id, target, turnID string, deliveryErr error) error {
	err := s.change(ctx, id, true, func(tx *change) error {
		q, err := s.readQueue(tx)
		if err != nil {
			return err
		}
		if q.row.PriorityTarget.String != target || q.row.PriorityTurn.String != turnID {
			return nil
		}
		if deliveryErr != nil {
			q.clearPriority()
			failure := agentrun.FailureCode(deliveryErr)
			q.row.ErrorCode, q.row.ErrorMsg = intValue(int64(failure.Code())), stringValue(failure.Error())
			return q.changed()
		}
		if tx.row.ActiveTurnID.String == turnID {
			q.row.PriorityReady = 1
			return q.save()
		}
		row, err := q.queued(target)
		if err != nil {
			return err
		}
		if _, err := s.dispatchQueued(q, &row, agentrun.TurnTriggerPriority, nil); err != nil {
			return err
		}
		tx.followup = q.followup
		return nil
	})
	if err != nil {
		return errors.Join(fmt.Errorf("acknowledge queue interrupt: %w", err), s.recoverCallback(ctx, id, err))
	}
	return nil
}
