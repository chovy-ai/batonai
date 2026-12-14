package conversation

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// running is a read snapshot of a session's running turn and the native session it runs in.
type running struct {
	session SessionRow
	turn    TurnRow
	native  NativeRow
}

// snapshot reads the turn when it is still running; ok is false for a missing session or a turn
// that has ended.
func (e *Engine) snapshot(ctx context.Context, sessionID, turnID string) (running, bool, error) {
	var out running
	ok := false
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var found bool
		var err error
		if out.session, found, err = e.repo.Session(ctx, sessionID); err != nil {
			return fmt.Errorf("read session: %w", err)
		} else if !found {
			return nil
		}
		if out.turn, found, err = e.repo.Turn(ctx, sessionID, turnID); err != nil {
			return fmt.Errorf("read turn: %w", err)
		} else if !found {
			return nil
		}
		if out.turn.Status != contract.TurnRunning {
			return nil
		}
		if out.native, err = e.repo.Native(ctx, out.turn.NativeSessionID); err != nil {
			return fmt.Errorf("read turn native session: %w", err)
		}
		ok = true
		return nil
	})
	if err != nil {
		return out, false, fmt.Errorf("read running turn snapshot: %w", err)
	}
	return out, ok, nil
}

// send delivers an opened turn. An unknown provider session is forgotten and retried once; any
// other failure ends the turn as failed with the failure's code.
func (e *Engine) send(ctx context.Context, sessionID string, job *sendJob) error {
	err := e.deliverTurn(ctx, sessionID, job)
	if errors.Is(err, contract.ErrUnknownProviderSession) {
		e.runtime.Forget(job.nativeID)
		err = e.deliverTurn(ctx, sessionID, job)
	}
	if err == nil {
		return nil
	}
	failed := turn.Completion{Status: contract.TurnFailed, Failure: contract.FailureCode(err)}
	return errors.Join(fmt.Errorf("deliver turn %s: %w", job.turnID, err), e.finish(ctx, sessionID, job.turnID, failed))
}

func (e *Engine) deliverTurn(ctx context.Context, sessionID string, job *sendJob) error {
	snap, ok, err := e.snapshot(ctx, sessionID, job.turnID)
	if err != nil || !ok {
		return err
	}
	if snap.turn.InterruptRequestedAt != 0 {
		return e.finish(ctx, sessionID, job.turnID, turn.Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted})
	}
	files, err := e.fetchAttachments(ctx, job.attach)
	if err != nil {
		return err
	}
	ok, err = e.openSession(ctx, sessionID, job, &snap)
	if err != nil || !ok {
		return err
	}
	in, err := e.input(ctx, job, &snap, files)
	if err != nil {
		return err
	}
	if err := e.runtime.Send(ctx, job.nativeID, &in); err != nil {
		return fmt.Errorf("send turn input: %w", err)
	}
	return e.afterSend(ctx, sessionID, job.turnID)
}

func (e *Engine) openSession(ctx context.Context, sessionID string, job *sendJob, snap *running) (bool, error) {
	prefs := snap.session.Settings
	launch := job.launch
	_, opened, err := e.runtime.Open(ctx, job.nativeID, &contract.ProviderSpec{
		Provider: snap.native.Provider, Cwd: snap.session.Cwd, Home: snap.native.Home,
		Launch: &launch, Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, PermissionMode: prefs.PermissionMode,
		NativeRef: snap.native.NativeRef,
	}, e.sink(sessionID, job.nativeID))
	if err != nil {
		return false, fmt.Errorf("open native session: %w", err)
	}
	if !opened {
		if err := e.runtime.SetPermissionMode(ctx, job.nativeID, prefs.PermissionMode); err != nil {
			return false, fmt.Errorf("apply permission mode: %w", err)
		}
		return true, nil
	}
	fresh, ok, err := e.snapshot(ctx, sessionID, job.turnID)
	if err != nil {
		return false, err
	}
	if !ok {
		if closeErr := e.runtime.Close(ctx, job.nativeID); closeErr != nil {
			e.logger.WarnContext(ctx, "close provider session opened after delete", "session_id", sessionID, "native_session_id", job.nativeID, "error", closeErr)
		}
		return false, nil
	}
	*snap = fresh
	return true, nil
}

// fetchAttachments downloads a message's attachments as local files; none does no IO. A failure
// wraps contract.ErrAttachmentUnavailable, which becomes the turn's failure reason.
func (e *Engine) fetchAttachments(ctx context.Context, attachments []contract.Attachment) ([]contract.ProviderAttachment, error) {
	if len(attachments) == 0 {
		return nil, nil
	}
	files, err := e.attach.Fetch(ctx, attachments)
	if err != nil {
		return nil, fmt.Errorf("fetch message attachments: %w", err)
	}
	return files, nil
}

// input builds the provider input: the downloaded attachments, the settings of the session and,
// when the input cleared a setting, the provider's default restored explicitly.
func (e *Engine) input(ctx context.Context, job *sendJob, snap *running, files []contract.ProviderAttachment) (contract.ProviderInput, error) {
	launch := job.launch
	in := contract.ProviderInput{Text: job.text, Launch: &launch, Compact: job.compact, Queued: true, Attachments: files}
	prefs := snap.session.Settings
	run := turn.Run{Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, Speed: prefs.Speed}
	if turn.NeedsDefaults(job.reset, prefs) {
		provider := snap.native.Provider
		models, err := e.runtime.Models(ctx, provider)
		if err != nil {
			return in, fmt.Errorf("read default provider settings: %w", err)
		}
		if run, err = turn.RestoreDefaults(run, provider, job.reset, models); err != nil {
			return in, fmt.Errorf("restore provider defaults: %w", err)
		}
	}
	in.Model, in.ReasoningEffort, in.Speed = run.Model, run.ReasoningEffort, run.Speed
	return in, nil
}

// afterSend delivers an interrupt requested while the send was in flight.
func (e *Engine) afterSend(ctx context.Context, sessionID, turnID string) error {
	snap, ok, err := e.snapshot(ctx, sessionID, turnID)
	if err != nil || !ok || snap.turn.InterruptRequestedAt == 0 {
		return err
	}
	return e.stopTurn(ctx, sessionID, turnID)
}

// finish completes turnID with c when it is still the running turn.
func (e *Engine) finish(ctx context.Context, sessionID, turnID string, c turn.Completion) error {
	err := e.change(ctx, sessionID, func(u *unit) error {
		t, ok, err := u.runningTurn()
		if err != nil || !ok || t.ID != turnID {
			return err
		}
		return u.completeTurn(&t, c, false)
	})
	if errors.Is(err, contract.ErrNotFound) {
		return nil
	}
	return err
}

// stopTurn delivers a recorded interrupt. When the provider has no running turn (or no open
// session) the turn is completed by finishInterrupt on the session's job key, behind any send.
func (e *Engine) stopTurn(ctx context.Context, sessionID, turnID string) error {
	snap, ok, err := e.snapshot(ctx, sessionID, turnID)
	if err != nil || !ok {
		return err
	}
	err = e.runtime.Interrupt(ctx, snap.native.ID)
	if noRunning(err) {
		e.enqueue(ctx, sessionID, "finish interrupted turn", func(ctx context.Context) error {
			return e.finishInterrupt(ctx, sessionID, turnID)
		})
		return nil
	}
	if err != nil {
		return fmt.Errorf("interrupt turn: %w: %w", contract.FailureCode(err), err)
	}
	return nil
}

// finishInterrupt delivers the interrupt again and, when nothing runs on the provider, completes
// the turn as interrupted (keeping a recorded 202016) and forgets a missing handle.
func (e *Engine) finishInterrupt(ctx context.Context, sessionID, turnID string) error {
	snap, ok, err := e.snapshot(ctx, sessionID, turnID)
	if err != nil || !ok {
		return err
	}
	err = e.runtime.Interrupt(ctx, snap.native.ID)
	if !noRunning(err) {
		if err != nil {
			return fmt.Errorf("interrupt turn: %w: %w", contract.FailureCode(err), err)
		}
		return nil
	}
	if errors.Is(err, contract.ErrUnknownProviderSession) {
		e.runtime.Forget(snap.native.ID)
	}
	return e.finish(ctx, sessionID, turnID, turn.Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted})
}

func noRunning(err error) bool {
	return errors.Is(err, contract.ErrUnknownProviderSession) || errors.Is(err, contract.ErrNoRunningTurn)
}

// sink binds provider events to the session and the native session they were opened for.
func (e *Engine) sink(sessionID, nativeID string) Sink {
	return func(ctx context.Context, ev *contract.ProviderEvent) error {
		return e.OnEvent(ctx, sessionID, nativeID, ev)
	}
}
