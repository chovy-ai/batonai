package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
)

// sendQueuedNow holds the queue before interrupting, so the selected item starts
// only after the provider acknowledges the stop and the observed turn has ended.
func (s *Service) sendQueuedNow(ctx context.Context, id string, action *biz.QueueAction) (biz.Queue, error) {
	var deliver agentrun.Followup
	var queue biz.Queue
	err := s.change(ctx, id, func(tx *change) error {
		var err error
		deliver, err = s.reservePriority(tx, action)
		if err != nil {
			return err
		}
		content, err := queueContent(tx.ctx, tx.q, &tx.row)
		queue = content.Queue
		return err
	})
	if err != nil || deliver == nil {
		return queue, err
	}
	deliveryErr := deliver(ctx)
	queue, finishErr := s.acknowledgePriority(context.WithoutCancel(ctx), id, action, deliveryErr)
	if deliveryErr != nil {
		return queue, errors.Join(fmt.Errorf("interrupt turn for queued submission: %w", deliveryErr), finishErr)
	}
	return queue, finishErr
}

func (s *Service) reservePriority(tx *change, action *biz.QueueAction) (agentrun.Followup, error) {
	if err := tx.checkQueueRevision(action.Revision); err != nil {
		return nil, err
	}
	if tx.row.Archived != 0 {
		return nil, biz.ErrArchived
	}
	row, err := tx.queuedSubmission(action.SubmissionID)
	if err != nil {
		return nil, err
	}
	session, err := s.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return nil, fmt.Errorf("read turn before queue handoff: %w", err)
	}
	if session.ActiveTurnID != action.ExpectedTurnID {
		return nil, agentrun.ErrNoRunningTurn
	}
	if session.ActiveTurnID == "" {
		return nil, s.dispatchQueued(tx, &row)
	}
	deliver, err := s.agents.Interrupt(tx.ctx, tx.row.SessionID, session.ActiveTurnID, false) // a queue handoff leaves delegations running
	if err != nil {
		return nil, fmt.Errorf("request turn interrupt for queue handoff: %w", err)
	}
	tx.row.QueuePriorityResume = flag(tx.row.QueuePaused == 0)
	tx.row.QueuePaused = 1
	tx.row.QueuePriorityTarget, tx.row.QueuePriorityTurn = stringValue(row.ID), stringValue(session.ActiveTurnID)
	return deliver, tx.queueChanged()
}

func (s *Service) acknowledgePriority(ctx context.Context, id string, action *biz.QueueAction, deliveryErr error) (biz.Queue, error) {
	var queue biz.Queue
	err := s.change(ctx, id, func(tx *change) error {
		if tx.row.QueuePriorityTarget.String == action.SubmissionID && tx.row.QueuePriorityTurn.String == action.ExpectedTurnID {
			if err := s.releasePriority(tx, deliveryErr); err != nil {
				return err
			}
		}
		content, err := queueContent(tx.ctx, tx.q, &tx.row)
		queue = content.Queue
		return err
	})
	return queue, err
}

func (s *Service) releasePriority(tx *change, deliveryErr error) error {
	if deliveryErr != nil {
		tx.clearPriority()
		failure := agentrun.FailureCode(deliveryErr)
		tx.row.QueueErrorCode, tx.row.QueueErrorMsg = intValue(int64(failure.Code())), stringValue(failure.Error())
		return tx.queueChanged()
	}
	session, err := s.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return fmt.Errorf("read turn after queue handoff: %w", err)
	}
	if session.ActiveTurnID != "" {
		tx.row.QueuePriorityReady = 1
		return nil
	}
	return s.dispatchPriority(tx)
}

func (s *Service) dispatchPriority(tx *change) error {
	target := tx.row.QueuePriorityTarget.String
	resume := tx.row.QueuePriorityResume != 0
	tx.clearPriority()
	if tx.row.Archived != 0 {
		return tx.queueChanged()
	}
	if resume {
		tx.clearQueuePause()
	}
	row, err := tx.queuedSubmission(target)
	if err != nil {
		return err
	}
	return s.dispatchQueued(tx, &row)
}

func (s *Service) dispatchQueued(tx *change, row *db.Submission) error {
	item, err := decodeItem(row.Item)
	if err != nil {
		return err
	}
	_, err = s.openTurn(tx, row, &item, nil)
	return err
}

func (tx *change) clearPriority() {
	tx.row.QueuePriorityTarget, tx.row.QueuePriorityTurn = sql.NullString{}, sql.NullString{}
	tx.row.QueuePriorityReady, tx.row.QueuePriorityResume = 0, 0
}
