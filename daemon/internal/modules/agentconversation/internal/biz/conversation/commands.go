package conversation

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// GetQueue reads a session's queue and its queued submissions.
func (e *Engine) GetQueue(ctx context.Context, id string) (contract.QueueContent, error) {
	var out contract.QueueContent
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		out, err = e.queueContent(ctx, &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read session queue: %w", err)
	}
	return out, nil
}

// queueContent reads the queue of a session row in the caller's transaction.
func (e *Engine) queueContent(ctx context.Context, row *SessionRow) (contract.QueueContent, error) {
	state, err := e.repo.Queue(ctx, row.ID)
	if err != nil {
		return contract.QueueContent{}, fmt.Errorf("read session queue: %w", err)
	}
	u := &unit{e: e, ctx: ctx, repo: e.repo, row: *row}
	content, err := queue.New(&queueStore{u: u}, nil, nil, time.Time{}, state).Content(ctx)
	if err != nil {
		return contract.QueueContent{}, fmt.Errorf("list queued submissions: %w", err)
	}
	return content, nil
}

// Submit accepts a user submission (B16 receipt, then archive and admission) and dispatches it
// when the queue can run it; provider delivery happens after commit.
func (e *Engine) Submit(ctx context.Context, id string, input contract.SubmitInput) (contract.SubmitResult, error) {
	item, err := queue.DecodeUserInput(input.Input)
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("decode submission: %w", err)
	}
	raw, err := queue.EncodeInput(&item)
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("encode submission: %w", err)
	}
	var out contract.SubmitResult
	err = e.change(ctx, id, func(u *unit) error {
		if err := e.checkReferences(u.ctx, &u.row, &item); err != nil {
			return err
		}
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		if out, err = q.Submit(u.ctx, &queue.Submit{Input: raw, RequestID: input.RequestID, CheckArchived: true}); err != nil {
			return fmt.Errorf("queue submission: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("submit to session: %w", err)
	}
	return out, nil
}

// Send submits input from another module; a delegation kind is a system submission.
func (e *Engine) Send(ctx context.Context, id string, input *contract.SendInput) (contract.SendResult, error) {
	raw, err := queue.SystemInput(input)
	if err != nil {
		return contract.SendResult{}, fmt.Errorf("encode system input: %w", err)
	}
	var out contract.SendResult
	err = e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		result, err := q.Submit(u.ctx, &queue.Submit{Input: raw, Context: input.Context, HoldReason: input.HoldReason})
		if err != nil {
			return fmt.Errorf("queue system input: %w", err)
		}
		out.SubmissionID = result.Submission.ID
		if result.Turn != nil {
			out.TurnID = result.Turn.ID
		}
		return nil
	})
	if err != nil {
		return contract.SendResult{}, fmt.Errorf("send session input: %w", err)
	}
	return out, nil
}

// Amend replaces a still-queued system submission; false when it is no longer queued.
func (e *Engine) Amend(ctx context.Context, id, submissionID string, input *contract.SendInput) (bool, error) {
	raw, err := queue.SystemInput(input)
	if err != nil {
		return false, fmt.Errorf("encode system input: %w", err)
	}
	amended := false
	err = e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		if amended, err = q.Amend(u.ctx, submissionID, raw, input.Context); err != nil {
			return fmt.Errorf("replace queued system input: %w", err)
		}
		return nil
	})
	if err != nil {
		return false, fmt.Errorf("amend session input: %w", err)
	}
	return amended, nil
}

// Withdraw removes a still-queued system submission; false when it is no longer queued.
func (e *Engine) Withdraw(ctx context.Context, id, submissionID string) (bool, error) {
	withdrawn := false
	err := e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		if withdrawn, err = q.Withdraw(u.ctx, submissionID); err != nil {
			return fmt.Errorf("remove queued system input: %w", err)
		}
		return nil
	})
	if err != nil {
		return false, fmt.Errorf("withdraw session input: %w", err)
	}
	return withdrawn, nil
}

// ResumeQueue unpauses a session's queue and dispatches its head.
func (e *Engine) ResumeQueue(ctx context.Context, id string) error {
	err := e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		return q.Resume(u.ctx)
	})
	if err != nil {
		return fmt.Errorf("resume session queue: %w", err)
	}
	return nil
}

// DispatchNext dispatches the head of an unpaused, idle queue.
func (e *Engine) DispatchNext(ctx context.Context, id string) error {
	err := e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		return q.Refill(u.ctx)
	})
	if err != nil {
		return fmt.Errorf("dispatch queued submission: %w", err)
	}
	return nil
}

// UpdateQueue applies a user queue action at its expected revision. A send-now that interrupts
// the running turn delivers the interrupt after commit and returns the queue after its
// acknowledgement.
func (e *Engine) UpdateQueue(ctx context.Context, id string, action *contract.QueueAction) (contract.Queue, error) {
	var out contract.Queue
	var delivered error
	interrupted := false
	err := e.change(ctx, id, func(u *unit) error {
		u.report = &delivered
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		if err := q.Update(u.ctx, action); err != nil {
			return fmt.Errorf("apply queue action: %w", err)
		}
		interrupted = len(u.direct) > 0
		content, err := q.Content(u.ctx)
		if err != nil {
			return fmt.Errorf("list queued submissions: %w", err)
		}
		out = content.Queue
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("update session queue: %w", err)
	}
	if delivered != nil {
		return out, fmt.Errorf("deliver queue action: %w", delivered)
	}
	if !interrupted {
		return out, nil
	}
	content, err := e.GetQueue(ctx, id)
	return content.Queue, err
}

// refillQueues gives freed capacity to waiting queues, oldest submission first. A failing
// session is logged and does not stop the others.
func (e *Engine) refillQueues(ctx context.Context) error {
	ids, err := e.repo.WaitingQueues(ctx)
	if err != nil {
		return fmt.Errorf("list queues waiting for capacity: %w", err)
	}
	for _, id := range ids {
		if err := e.DispatchNext(ctx, id); err != nil {
			e.logger.ErrorContext(ctx, "dispatch queue waiting for capacity", "session_id", id, "error", err)
		}
	}
	return nil
}
