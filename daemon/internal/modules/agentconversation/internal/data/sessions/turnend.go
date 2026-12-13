package sessions

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// Background task text bounds.
const (
	maxTaskDescription = 500
	maxTaskSummary     = 2000
)

// recordCompletion stores the provider's usage and completes the turn.
func (u *unit) recordCompletion(t *db.Turn, ev *agentrun.Event) error {
	if usage := ev.Usage; usage != nil {
		t.InputTokens, t.CachedInputTokens = nullInt(usage.InputTokens), nullInt(usage.CachedInputTokens)
		t.OutputTokens, t.ReasoningTokens = nullInt(usage.OutputTokens), nullInt(usage.ReasoningTokens)
		t.CostUsd = sql.NullFloat64{Float64: usage.CostUSD, Valid: true}
		if usage.Context != nil {
			t.ContextTokens, t.ContextModel = nullInt(usage.Context.UsedTokens), null(usage.Context.Model)
			if usage.Context.LimitTokens != nil && *usage.Context.LimitTokens > 0 {
				t.ContextLimit = nullInt(*usage.Context.LimitTokens)
			}
		}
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
func (u *unit) completeTurn(t *db.Turn, c turn.Completion, restart bool) error {
	if t.Status != string(contract.TurnRunning) {
		return nil
	}
	c = turn.Complete(turn.Running{InterruptRequested: t.InterruptRequestedAt.Valid, InterruptCode: t.InterruptCode.Int64}, c, restart)
	t.Status, t.EndedAt = string(c.Status), nullInt(u.ms())
	t.ErrorCode, t.ErrorMsg = reasonText(c.Failure)
	if err := saveTurn(u.ctx, u.q, t); err != nil {
		return err
	}
	u.setRunning("")
	event, err := u.emit(t.ID, "", contract.EventTurnCompleted, 0, TurnOf(t))
	if err != nil || restart {
		return err
	}
	if err := u.cancelPending(t.ID, false); err != nil {
		return err
	}
	if c.Status == contract.TurnCompleted && u.main() {
		u.row.CompletionSeq = event.Seq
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
func (u *unit) sessionFailed(nativeID string, failure *agentrun.FailureError) error {
	u.e.logger.WarnContext(u.ctx, "provider session failed", "session_id", u.id(), "native_session_id", nativeID, "error", failure)
	var cause error = contract.ErrProvider
	if failure != nil {
		cause = failure
	}
	if handle, ok := u.e.runtime.Handle(nativeID); ok {
		u.e.runtime.Forget(nativeID)
		u.later("close failed provider session", func(ctx context.Context) error { return u.e.runtime.CloseHandle(ctx, handle) })
	}
	if err := u.cancelBackgroundTasks(); err != nil {
		return err
	}
	t, ok, err := u.runningTurn()
	if err != nil {
		return err
	}
	if ok && t.NativeSessionID.String == nativeID {
		if err := u.completeTurn(&t, turn.Completion{Status: contract.TurnFailed, Failure: contract.FailureCode(cause)}, false); err != nil {
			return err
		}
	}
	if failure == nil || !turn.LostOn(failure) {
		return nil
	}
	row, err := u.q.GetNativeSession(u.ctx, nativeID)
	if err != nil {
		return fmt.Errorf("read lost native session: %w", err)
	}
	if err := u.q.SaveNativeSession(u.ctx, db.SaveNativeSessionParams{NativeRef: row.NativeRef, Status: contract.NativeRetired, ID: nativeID}); err != nil {
		return fmt.Errorf("mark native session lost: %w", err)
	}
	return nil
}

// keepStreamed keeps the stored text or output of an item whose new snapshot omits it.
func keepStreamed(item *agentrun.Item, stored string) (*agentrun.Item, error) {
	if item.Text != nil && item.Output != "" {
		return item, nil
	}
	var previous agentrun.Item
	if err := json.Unmarshal([]byte(stored), &previous); err != nil {
		return nil, fmt.Errorf("decode stored item: %w", err)
	}
	merged := *item
	if merged.Text == nil && previous.Text != nil && (item.Kind == contract.ItemAssistantText || item.Kind == contract.ItemReasoning) {
		merged.Text = previous.Text
	}
	if merged.Output == "" {
		merged.Output = previous.Output
	}
	return &merged, nil
}

// recordBackgroundTask mirrors a provider background task as a session row and a
// background_task item. A task is created only when it starts and changes only while running.
func (u *unit) recordBackgroundTask(update *agentrun.BackgroundTask) error {
	if update == nil || update.NativeID == "" {
		return nil
	}
	row, err := u.q.GetBackgroundTask(u.ctx, db.GetBackgroundTaskParams{SessionID: u.id(), TaskRef: update.NativeID})
	created := missing(err)
	if err != nil && !created {
		return fmt.Errorf("read background task: %w", err)
	}
	if created {
		if !update.Started {
			return nil
		}
		turnID, err := u.taskOriginTurn()
		if err != nil || turnID == "" {
			return err
		}
		itemID, err := u.e.newID()
		if err != nil {
			return err
		}
		row = db.SessionBackgroundTask{SessionID: u.id(), TaskRef: update.NativeID, TurnID: turnID, ItemID: itemID}
	} else if row.Status != string(contract.ItemInProgress) {
		return nil
	}
	if update.Description != "" {
		row.Description = session.Preview(update.Description, maxTaskDescription)
	}
	if update.Summary != "" {
		row.Summary = truncate(update.Summary, maxTaskSummary)
	}
	row.Status = string(update.Status)
	return u.saveBackgroundTask(&row, created)
}

func (u *unit) taskOriginTurn() (string, error) {
	t, ok, err := u.runningTurn()
	if err != nil || ok {
		return t.ID, err
	}
	latest, err := u.q.LatestTurn(u.ctx, u.id())
	if missing(err) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("find background task origin: %w", err)
	}
	return latest.ID, nil
}

// cancelBackgroundTasks ends every open background task of the session.
func (u *unit) cancelBackgroundTasks() error {
	rows, err := u.q.OpenBackgroundTasks(u.ctx, u.id())
	if err != nil {
		return fmt.Errorf("read open background tasks: %w", err)
	}
	for i := range rows {
		rows[i].Status = string(contract.ItemCancelled)
		if err := u.saveBackgroundTask(&rows[i], false); err != nil {
			return err
		}
	}
	return nil
}

func (u *unit) saveBackgroundTask(row *db.SessionBackgroundTask, created bool) error {
	if err := u.q.UpsertBackgroundTask(u.ctx, db.UpsertBackgroundTaskParams(*row)); err != nil {
		return fmt.Errorf("save background task: %w", err)
	}
	typ := contract.EventItemUpdated
	switch {
	case created:
		typ = contract.EventItemStarted
	case row.Status != string(contract.ItemInProgress):
		typ = contract.EventItemCompleted
	}
	text := strings.TrimSpace(row.Description + "\n" + row.Summary)
	t, err := u.turnByID(row.TurnID)
	if err != nil {
		return err
	}
	return u.recordItem(&t, typ, &agentrun.Item{
		ID: row.ItemID, Kind: contract.ItemBackgroundTask, Status: contract.ItemStatus(row.Status), Text: &text,
	})
}

func truncate(text string, limit int) string {
	runes := []rune(text)
	if len(runes) <= limit {
		return text
	}
	return string(runes[:limit])
}
