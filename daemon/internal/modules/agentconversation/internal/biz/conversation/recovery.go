package conversation

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// EventRetention is how long the change log keeps events (B21); each session's completion event
// is kept regardless.
const EventRetention = 24 * time.Hour

// Recover runs once at startup, before any provider work (§4.15). Each session with a running
// turn, an open background task, a pending interaction or a queued submission is recovered in
// its own transaction: open background tasks are cancelled, pending interactions are detached
// (still answerable), the running turn ends interrupted with contract.ErrDaemonRestarted (a
// recorded 202016 survives) without advancing the queue, a send-now reservation is released, a
// non-empty queue pauses with 202014, and a pending native session that never received a
// native_ref is retired so the next turn opens one with reason recovery. Native sessions are
// kept otherwise; their handles did not survive the restart. Every session is attempted; the
// failures are joined.
func (e *Engine) Recover(ctx context.Context) error {
	var ids []string
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		ids, err = e.repo.RecoverableSessionIDs(ctx)
		return wrapNonNil("read recoverable sessions", err)
	})
	if err != nil {
		return fmt.Errorf("list sessions to recover: %w", err)
	}
	var failed error
	for _, id := range ids {
		if err := e.change(ctx, id, func(u *unit) error { return u.recover() }); err != nil && !errors.Is(err, contract.ErrNotFound) {
			e.logger.ErrorContext(ctx, "recover session", "session_id", id, "error", err)
			failed = errors.Join(failed, fmt.Errorf("recover session %s: %w", id, err))
		}
	}
	return failed
}

func (u *unit) recover() error {
	if err := u.cancelBackgroundTasks(); err != nil {
		return err
	}
	pending, err := u.repo.PendingInteractions(u.ctx, u.id())
	if err != nil {
		return fmt.Errorf("read pending interactions: %w", err)
	}
	for i := range pending {
		pending[i].Detached = true
		if err := u.repo.SaveInteraction(u.ctx, u.id(), &pending[i]); err != nil {
			return fmt.Errorf("detach interaction: %w", err)
		}
	}
	t, running, err := u.runningTurn()
	if err != nil {
		return err
	}
	if running {
		if err := u.completeTurn(&t, turn.Restarted(), true); err != nil {
			return err
		}
	}
	q, err := u.queueOf()
	if err != nil {
		return err
	}
	if err := q.Recover(u.ctx); err != nil {
		return fmt.Errorf("pause interrupted queue: %w", err)
	}
	return u.retireStaleNative()
}

// retireStaleNative retires an active native session that is pending without a native_ref.
func (u *unit) retireStaleNative() error {
	if u.row.ActiveNativeSessionID == "" {
		return nil
	}
	row, err := u.repo.Native(u.ctx, u.row.ActiveNativeSessionID)
	if err != nil {
		return fmt.Errorf("read active native session: %w", err)
	}
	if !turn.StaleAfterRestart(&turn.Native{ID: row.ID, Provider: row.Provider, Home: row.Home, NativeRef: row.NativeRef, Status: row.Status}) {
		return nil
	}
	if err := u.repo.SaveNative(u.ctx, row.ID, row.NativeRef, contract.NativeRetired); err != nil {
		return fmt.Errorf("retire stale native session: %w", err)
	}
	return nil
}

// PurgeEvents deletes change-log events older than EventRetention, except each session's
// completion event, and returns how many it deleted.
func (e *Engine) PurgeEvents(ctx context.Context) (int64, error) {
	cutoff := e.clock.Now().Add(-EventRetention).UnixMilli()
	var purged int64
	err := e.tx.InTx(ctx, func(ctx context.Context) error {
		var err error
		purged, err = e.repo.PurgeEvents(ctx, cutoff)
		return wrapNonNil("delete expired events", err)
	})
	if err != nil {
		return 0, fmt.Errorf("purge expired session events: %w", err)
	}
	return purged, nil
}

// SchedulePurge queues one event purge on the job key "event-purge"; the periodic trigger
// (a daily maintenance callback) belongs to the composition root.
func (e *Engine) SchedulePurge(ctx context.Context) {
	parent := trace.Parent(ctx)
	e.jobs.Enqueue(jobPurge, func(ctx context.Context) error {
		ctx = trace.WithParent(ctx, parent)
		purged, err := e.PurgeEvents(ctx)
		if err != nil {
			return err
		}
		e.logger.InfoContext(ctx, "purged expired session events", "events", purged)
		return nil
	})
}
