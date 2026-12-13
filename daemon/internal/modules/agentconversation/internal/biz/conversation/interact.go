package conversation

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// InterruptTurn records the interrupt of the running turn and pauses the queue without a reason
// in one transaction, then delivers the interrupt; the delivery error is returned when the
// caller owns the transaction.
func (e *Engine) InterruptTurn(ctx context.Context, id, turnID string) error {
	var delivered error
	err := e.change(ctx, id, func(u *unit) error {
		u.report = &delivered
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		return q.Interrupt(u.ctx, turnID)
	})
	if err != nil {
		return fmt.Errorf("interrupt session turn: %w", err)
	}
	if delivered != nil {
		return fmt.Errorf("deliver session interrupt: %w", delivered)
	}
	return nil
}

// requestInterrupt implements queue.Host.Interrupt: the intent is recorded before delivery. A
// send-now target is acknowledged in a new transaction once the delivery returned.
func (u *unit) requestInterrupt(turnID, priorityTarget string) error {
	t, err := u.turnByID(turnID)
	if err != nil {
		return err
	}
	if t.InterruptRequestedAt == 0 {
		t.InterruptRequestedAt = u.ms()
		if err := u.repo.SaveTurn(u.ctx, &t); err != nil {
			return fmt.Errorf("save turn: %w", err)
		}
	}
	id, e := u.id(), u.e
	u.deliver(func(ctx context.Context) error {
		err := e.stopTurn(ctx, id, turnID)
		if priorityTarget == "" {
			return err
		}
		return errors.Join(err, e.acknowledgePriority(ctx, id, priorityTarget, turnID, err))
	})
	return nil
}

// acknowledgePriority settles a send-now reservation after its interrupt delivery; a failure
// recovers the session like a failed provider callback.
func (e *Engine) acknowledgePriority(ctx context.Context, id, target, turnID string, deliveryErr error) error {
	err := e.change(ctx, id, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		return q.AcknowledgePriority(u.ctx, target, turnID, deliveryErr)
	})
	if err != nil {
		return errors.Join(fmt.Errorf("acknowledge send-now interrupt: %w", err), e.recoverCallback(ctx, id, "", err))
	}
	return nil
}

// CancelChild records a parent-requested stop (202016) of the child's running turn without
// pausing its queue; after commit the stop is delivered on the child's job key, so a delayed
// cancel can never reach a later turn.
func (e *Engine) CancelChild(ctx context.Context, parentID, childID, turnID string) error {
	err := e.change(ctx, childID, func(u *unit) error {
		if u.row.ParentSessionID != parentID || parentID == "" {
			return contract.ErrDelegationNotFound
		}
		t, ok, err := u.runningTurn()
		if err != nil {
			return err
		}
		if !ok || turnID == "" || t.ID != turnID {
			return contract.ErrNoRunningTurn
		}
		if t.InterruptRequestedAt == 0 {
			t.InterruptRequestedAt = u.ms()
		}
		t.InterruptCode = int64(contract.ErrCancelledByParent.Code())
		if err := u.repo.SaveTurn(u.ctx, &t); err != nil {
			return fmt.Errorf("save turn: %w", err)
		}
		u.later("cancel child turn", func(ctx context.Context) error { return e.finishInterrupt(ctx, childID, turnID) })
		return nil
	})
	if errors.Is(err, contract.ErrNotFound) {
		err = contract.ErrDelegationNotFound
	}
	if err != nil {
		return fmt.Errorf("cancel child turn: %w", err)
	}
	return nil
}

// Steer delivers input to the running turn first and only then records it as a steered message.
func (e *Engine) Steer(ctx context.Context, id, itemJSON string) (contract.Message, error) {
	if err := e.tx.RequireNoWriteTx(ctx); err != nil {
		return contract.Message{}, fmt.Errorf("steer session turn: %w", err)
	}
	item, err := queue.DecodeUserItem(itemJSON)
	if err != nil {
		return contract.Message{}, fmt.Errorf("decode steer input: %w", err)
	}
	t, prefix, err := e.steerTarget(ctx, id, &item)
	if err != nil {
		return contract.Message{}, err
	}
	in := contract.ProviderInput{Text: turn.InputText(prefix, item.Text, "")}
	for _, ref := range item.Files {
		file, err := e.files.Get(ctx, ref.ID)
		if err != nil {
			return contract.Message{}, fmt.Errorf("read steer file: %w: %w", contract.ErrInvalidItem, err)
		}
		in.Attachments = append(in.Attachments, contract.ProviderAttachment{Path: file.Path, MimeType: file.MimeType, Name: ref.Name})
	}
	for _, path := range item.Paths {
		in.Attachments = append(in.Attachments, contract.ProviderAttachment{Path: path.Path})
	}
	if err := e.runtime.Steer(ctx, t.NativeSessionID, &in); err != nil {
		if noRunning(err) {
			return contract.Message{}, fmt.Errorf("steer session turn: %w: %w", contract.ErrNoRunningTurn, err)
		}
		return contract.Message{}, fmt.Errorf("steer session turn: %w: %w", contract.FailureCode(err), err)
	}
	var out contract.Message
	err = e.change(ctx, id, func(u *unit) error {
		steered, err := u.turnByID(t.ID)
		if err != nil {
			return err
		}
		if item.Files, err = u.retainFiles(u.ctx, item.Files); err != nil {
			return err
		}
		out, err = u.saveMessage(&steered, "", &item, true)
		return err
	})
	if err != nil {
		return contract.Message{}, fmt.Errorf("record steered message: %w", err)
	}
	return out, nil
}

// steerTarget reads the running turn that has an open provider session, and the reference prefix.
func (e *Engine) steerTarget(ctx context.Context, id string, item *contract.SubmitItem) (TurnRow, string, error) {
	var t TurnRow
	var prefix string
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		var ok bool
		if t, ok, err = e.repo.RunningTurn(ctx, id); err != nil {
			return fmt.Errorf("read running turn: %w", err)
		} else if !ok {
			return contract.ErrNoRunningTurn
		}
		if _, ok := e.runtime.Handle(t.NativeSessionID); !ok {
			return contract.ErrNoRunningTurn
		}
		if err := e.checkReferences(ctx, &row, item); err != nil {
			return err
		}
		prefix, err = e.referencePrefix(ctx, item.References)
		return err
	})
	if err != nil {
		return t, "", fmt.Errorf("read steer target: %w", err)
	}
	return t, prefix, nil
}

// AnswerInteraction resolves a pending interaction with the user's answer; the first answer wins
// (201008 afterwards). An attached answer is delivered unstripped after commit; once every
// detached interaction of a turn is answered they are continued by a resume submission.
func (e *Engine) AnswerInteraction(ctx context.Context, id, interactionID string, status contract.InteractionStatus, answerJSON string) error {
	var delivered error
	err := e.change(ctx, id, func(u *unit) error {
		u.report = &delivered
		record, ok, err := u.repo.Interaction(u.ctx, id, interactionID)
		if err != nil {
			return fmt.Errorf("read interaction: %w", err)
		}
		if !ok {
			return contract.ErrInteractionNotPending
		}
		response, err := record.Respond(status, answerJSON, u.now)
		if err != nil {
			return fmt.Errorf("answer interaction: %w", err)
		}
		if err := u.resolved(&record); err != nil {
			return err
		}
		if record.Detached {
			return u.continueDetached(record.TurnID)
		}
		native := u.row.ActiveNativeSessionID
		if _, ok := e.runtime.Handle(native); ok {
			u.deliver(func(ctx context.Context) error {
				if err := e.runtime.Respond(ctx, native, interactionID, response); err != nil {
					return fmt.Errorf("deliver interaction answer: %w: %w", contract.FailureCode(err), err)
				}
				return nil
			})
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("answer session interaction: %w", err)
	}
	return delivered
}

// continueDetached submits the resume of a turn's detached interactions once all are answered.
func (u *unit) continueDetached(turnID string) error {
	records, err := u.repo.TurnInteractions(u.ctx, u.id(), turnID)
	if err != nil {
		return fmt.Errorf("read detached interactions: %w", err)
	}
	answered := interaction.AnsweredDetached(records)
	if answered == nil {
		return nil
	}
	raw, err := queue.EncodeItem(&contract.SubmitItem{
		Text: interaction.ResumeText(answered), Files: []contract.FileRef{}, Paths: []contract.PathRef{},
	})
	if err != nil {
		return fmt.Errorf("encode detached resume: %w", err)
	}
	q, err := u.queueOf()
	if err != nil {
		return err
	}
	if _, err := q.Submit(u.ctx, &queue.Submit{Item: raw, Resumes: interaction.IDs(answered)}); err != nil {
		return fmt.Errorf("resume detached interactions: %w", err)
	}
	return nil
}
