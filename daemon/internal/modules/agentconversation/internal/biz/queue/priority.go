package queue

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// sendQueuedNow holds the queue before interrupting, so the selected item starts
// only after the provider acknowledges the stop and the observed turn has ended.
func (q *SubmissionQueue) sendQueuedNow(ctx context.Context, id string, action *contract.QueueAction) (contract.Queue, error) {
	var deliver conversation.Followup
	var out contract.Queue
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		var err error
		deliver, err = q.reservePriority(u, action)
		if err != nil {
			return err
		}
		content, err := q.ReadQueueContent(u.Ctx, &u.Row)
		out = content.Queue
		return err
	})
	if err != nil {
		return out, fmt.Errorf("reserve priority submission: %w", err)
	}
	if deliver == nil {
		return out, nil
	}
	deliveryErr := deliver(ctx)
	out, finishErr := q.acknowledgePriority(context.WithoutCancel(ctx), id, action, deliveryErr)
	if deliveryErr != nil {
		return out, errors.Join(fmt.Errorf("interrupt turn for queued submission: %w", deliveryErr), finishErr)
	}
	return out, finishErr
}

func (q *SubmissionQueue) reservePriority(u *conversation.ChangeUnit, action *contract.QueueAction) (conversation.Followup, error) {
	if err := CheckQueueRevision(u, action.Revision); err != nil {
		return nil, err
	}
	if u.Row.Archived {
		return nil, contract.ErrArchived
	}
	row, err := q.QueuedSubmission(u, action.SubmissionID)
	if err != nil {
		return nil, err
	}
	session, err := q.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return nil, fmt.Errorf("read turn before queue handoff: %w", err)
	}
	if session.ActiveTurnID != action.ExpectedTurnID {
		return nil, contract.ErrNoRunningTurn
	}
	if session.ActiveTurnID == "" {
		return nil, q.dispatchQueued(u, &row)
	}
	deliver, err := q.runtime.Interrupt(u.Ctx, u.Row.SessionID, session.ActiveTurnID, false) // queue handoff leaves delegations running
	if err != nil {
		return nil, fmt.Errorf("request turn interrupt for queue handoff: %w", err)
	}
	u.Row.QueuePriorityResume = !u.Row.QueuePaused
	u.Row.QueuePaused = true
	u.Row.QueuePriorityTarget, u.Row.QueuePriorityTurn = row.ID, session.ActiveTurnID
	return deliver, q.queueChanged(u)
}

func (q *SubmissionQueue) acknowledgePriority(ctx context.Context, id string, action *contract.QueueAction, deliveryErr error) (contract.Queue, error) {
	var out contract.Queue
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		if u.Row.QueuePriorityTarget == action.SubmissionID && u.Row.QueuePriorityTurn == action.ExpectedTurnID {
			if err := q.releasePriority(u, deliveryErr); err != nil {
				return err
			}
		}
		content, err := q.ReadQueueContent(u.Ctx, &u.Row)
		out = content.Queue
		return err
	})
	if err != nil {
		return out, fmt.Errorf("acknowledge priority submission: %w", err)
	}
	return out, nil
}

func (q *SubmissionQueue) releasePriority(u *conversation.ChangeUnit, deliveryErr error) error {
	if deliveryErr != nil {
		u.ClearPriority()
		failure := contract.FailureCode(deliveryErr)
		code, msg := conversation.FormatPauseError(failure)
		u.Row.QueueErrorCode, u.Row.HasQueueError, u.Row.QueueErrorMsg = code, true, msg
		return q.queueChanged(u)
	}
	session, err := q.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return fmt.Errorf("read turn after queue handoff: %w", err)
	}
	if session.ActiveTurnID != "" {
		u.Row.QueuePriorityReady = true
		return nil
	}
	return q.dispatchPriority(u)
}

func (q *SubmissionQueue) dispatchPriority(u *conversation.ChangeUnit) error {
	target := u.Row.QueuePriorityTarget
	resume := u.Row.QueuePriorityResume
	u.ClearPriority()
	if u.Row.Archived {
		return q.queueChanged(u)
	}
	if resume {
		u.ClearQueuePause()
	}
	row, err := q.QueuedSubmission(u, target)
	if err != nil {
		return err
	}
	return q.dispatchQueued(u, &row)
}

func (q *SubmissionQueue) dispatchQueued(u *conversation.ChangeUnit, row *SubmissionRecord) error {
	item, err := decodeItem(row.Item)
	if err != nil {
		return err
	}
	_, err = q.openTurn(u, row, &item, nil)
	return err
}
