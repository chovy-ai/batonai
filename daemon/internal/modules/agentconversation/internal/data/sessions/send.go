package sessions

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// running is a read snapshot of a session's running turn and the native session it runs in.
type running struct {
	session db.Session
	turn    db.Turn
	native  db.NativeSession
}

// snapshot reads the turn when it is still running; ok is false for a missing session or a turn
// that has ended.
func (e *Engine) snapshot(ctx context.Context, sessionID, turnID string) (running, bool, error) {
	var out running
	ok := false
	err := e.store.InReadTx(ctx, func(ctx context.Context) error {
		q := db.New(e.store.DB(ctx))
		var err error
		if out.session, err = q.GetSession(ctx, sessionID); missing(err) {
			return nil
		} else if err != nil {
			return fmt.Errorf("read session: %w", err)
		}
		if out.turn, err = q.GetTurn(ctx, db.GetTurnParams{SessionID: sessionID, ID: turnID}); missing(err) {
			return nil
		} else if err != nil {
			return fmt.Errorf("read turn: %w", err)
		}
		if out.turn.Status != string(contract.TurnRunning) {
			return nil
		}
		if out.native, err = q.GetNativeSession(ctx, out.turn.NativeSessionID.String); err != nil {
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
	if errors.Is(err, agentrun.ErrUnknownSession) {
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
	if snap.turn.InterruptRequestedAt.Valid {
		return e.finish(ctx, sessionID, job.turnID, turn.Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted})
	}
	prefs := settingsOf(&snap.session)
	launch := job.launch
	_, opened, err := e.runtime.Open(ctx, job.nativeID, &agentrun.Spec{
		Provider: agentrun.Provider(snap.native.Provider), Cwd: snap.session.Cwd, Home: snap.native.Home.String,
		Launch: &launch, Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, PermissionMode: prefs.PermissionMode,
		NativeRef: snap.native.NativeRef.String,
	}, e.sink(sessionID, job.nativeID))
	if err != nil {
		return fmt.Errorf("open native session: %w", err)
	}
	if !opened {
		if err := e.runtime.SetPermissionMode(ctx, job.nativeID, prefs.PermissionMode); err != nil {
			return fmt.Errorf("apply permission mode: %w", err)
		}
	}
	in, err := e.input(ctx, job, &snap)
	if err != nil {
		return err
	}
	if err := e.runtime.Send(ctx, job.nativeID, &in); err != nil {
		return fmt.Errorf("send turn input: %w", err)
	}
	return e.afterSend(ctx, sessionID, job.turnID)
}

// input builds the provider input: stored files as attachments, local paths, the settings of the
// session and, when the item cleared a setting, the provider's default restored explicitly.
func (e *Engine) input(ctx context.Context, job *sendJob, snap *running) (agentrun.Input, error) {
	launch := job.launch
	in := agentrun.Input{Text: job.text, Launch: &launch, Compact: job.compact, Queued: true}
	for _, ref := range job.files {
		file, err := e.files.Get(ctx, ref.ID)
		if err != nil {
			return in, fmt.Errorf("read input file: %w", err)
		}
		in.Attachments = append(in.Attachments, agentrun.Attachment{Path: file.Path, MimeType: file.MimeType, Name: ref.Name})
	}
	for _, path := range job.paths {
		in.Attachments = append(in.Attachments, agentrun.Attachment{Path: path.Path})
	}
	prefs := settingsOf(&snap.session)
	run := turn.Run{Model: prefs.Model, ReasoningEffort: prefs.ReasoningEffort, ServiceTier: prefs.ServiceTier}
	if turn.NeedsDefaults(job.reset, prefs) {
		provider := contract.Provider(snap.native.Provider)
		models, err := e.runtime.Models(ctx, provider)
		if err != nil {
			return in, fmt.Errorf("read default provider settings: %w", err)
		}
		if run, err = turn.RestoreDefaults(run, provider, job.reset, models); err != nil {
			return in, fmt.Errorf("restore provider defaults: %w", err)
		}
	}
	in.Model, in.ReasoningEffort, in.ServiceTier = run.Model, run.ReasoningEffort, run.ServiceTier
	return in, nil
}

// afterSend delivers an interrupt requested while the send was in flight.
func (e *Engine) afterSend(ctx context.Context, sessionID, turnID string) error {
	snap, ok, err := e.snapshot(ctx, sessionID, turnID)
	if err != nil || !ok || !snap.turn.InterruptRequestedAt.Valid {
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
	if errors.Is(err, agentrun.ErrUnknownSession) {
		e.runtime.Forget(snap.native.ID)
	}
	return e.finish(ctx, sessionID, turnID, turn.Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted})
}

func noRunning(err error) bool {
	return errors.Is(err, agentrun.ErrUnknownSession) || errors.Is(err, agentrun.ErrNoRunningTurn)
}

// sink binds provider events to the session and the native session they were opened for.
func (e *Engine) sink(sessionID, nativeID string) agentrun.Sink {
	return agentrun.SinkFunc(func(ctx context.Context, ev *agentrun.Event) error {
		return e.OnEvent(ctx, sessionID, nativeID, ev)
	})
}
