package conversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// recordCompletion stores the provider's usage and completes the turn.
func (u *unit) recordCompletion(t *TurnRow, ev *contract.ProviderEvent) error {
	if ev.Usage != nil {
		t.Usage = storedUsage(ev.Usage)
	}
	var failure error
	if ev.Failure != nil {
		failure = ev.Failure
		u.e.logger.WarnContext(u.ctx, "provider turn failed", "session_id", u.id(), "turn_id", t.ID, "error", ev.Failure)
	}
	return u.completeTurn(t, turn.ProviderCompletion(ev.TurnStatus, failure), false)
}

// completeTurn ends a running turn with the status turn.Complete chooses and emits
// turn.completed. Outside a restart it also cancels the turn's attached pending interactions,
// records a main session's completion (and the title hook), advances the queue and refills
// freed capacity after commit.
func (u *unit) completeTurn(t *TurnRow, c turn.Completion, restart bool) error {
	if t.Status != contract.TurnRunning {
		return nil
	}
	c = turn.Complete(turn.Running{InterruptRequested: t.InterruptRequestedAt != 0, InterruptCode: t.InterruptCode}, c, restart)
	t.Status, t.EndedAt, t.Reason = c.Status, u.ms(), turn.ReasonOf(c.Failure)
	if err := u.repo.SaveTurn(u.ctx, t); err != nil {
		return fmt.Errorf("save turn: %w", err)
	}
	u.setRunning("")
	event, err := u.emit(t.ID, "", contract.EventTurnCompleted, 0, t.Resource())
	if err != nil || restart {
		return err
	}
	if err := u.cancelPending(t.ID, false); err != nil {
		return err
	}
	if c.Status == contract.TurnCompleted && u.main() {
		u.row.CompletedTurnID, u.row.CompletionSeq = t.ID, event.Seq
		u.titleTurn = t.ID
	}
	q, err := u.queueOf()
	if err != nil {
		return err
	}
	u.refill = true
	if err := q.AfterTurn(u.ctx, t.ID, c.Status); err != nil {
		return fmt.Errorf("advance queue: %w", err)
	}
	return nil
}

// sessionFailed handles a provider process that exited or failed to open: open background tasks
// end, the native session's running turn fails with the failure's code, a rejected resume marks
// the native session lost (retired while still active) and the handle is closed after commit.
func (u *unit) sessionFailed(nativeID string, failure *contract.ProviderFailureError) error {
	u.e.logger.WarnContext(u.ctx, "provider session failed", "session_id", u.id(), "native_session_id", nativeID, "error", failure)
	var cause error = contract.ErrProvider
	if failure != nil {
		cause = failure
	}
	runtime := u.e.runtime
	if handle, ok := runtime.Handle(nativeID); ok {
		runtime.Forget(nativeID)
		u.later("close failed provider session", func(ctx context.Context) error { return runtime.CloseHandle(ctx, handle) })
	}
	if err := u.cancelBackgroundTasks(); err != nil {
		return err
	}
	t, ok, err := u.runningTurn()
	if err != nil {
		return err
	}
	if ok && t.NativeSessionID == nativeID {
		if err := u.completeTurn(&t, turn.Completion{Status: contract.TurnFailed, Failure: contract.FailureCode(cause)}, false); err != nil {
			return err
		}
	}
	if failure == nil || !turn.LostOn(failure) {
		return nil
	}
	row, err := u.repo.Native(u.ctx, nativeID)
	if err != nil {
		return fmt.Errorf("read lost native session: %w", err)
	}
	if err := u.repo.SaveNative(u.ctx, nativeID, row.NativeRef, contract.NativeRetired); err != nil {
		return fmt.Errorf("mark native session lost: %w", err)
	}
	return nil
}
