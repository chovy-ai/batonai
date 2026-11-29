package agentrunimpl

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (s *Sessions) onEvent(ctx context.Context, id string, event *agentrun.Event) (err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			err = safego.Recovered(recovered)
		}
		if err != nil {
			err = errors.Join(err, s.recoverCallback(ctx, id, err))
		}
	}()
	if event.Type == agentrun.EventSessionFailed {
		s.logger.WarnContext(ctx, "agent session failed", "session_id", id, "error", event.Failure)
		err := s.change(ctx, id, true, s.cancelBackgroundTasks)
		if isMissing(err) {
			return nil
		}
		return err
	}
	item, err := s.storeItemImage(ctx, event.Item)
	if err != nil {
		return err
	}
	if event.Type == agentrun.EventItemCompleted {
		s.noteProviderChanges(id, item)
	}
	var observed workspaceObservation
	if event.Type == agentrun.EventTurnCompleted {
		observed = s.endWorkspaceObservation(ctx, id, "")
	}
	err = s.change(ctx, id, true, func(tx *change) error {
		return s.recordEvent(tx, event, item, observed)
	})
	if isMissing(err) {
		s.logger.WarnContext(ctx, "discard agent event for missing session", "session_id", id, "type", event.Type)
		return nil
	}
	return err
}

func (s *Sessions) storeItemImage(ctx context.Context, item *agentrun.Item) (*agentrun.Item, error) {
	if item == nil || len(item.ImageData) == 0 {
		return item, nil
	}
	file, err := s.files.Put(ctx, filestore.PutInput{
		Body: bytes.NewReader(item.ImageData),
		Name: item.ID, MimeType: item.MimeType, MaxBytes: 25 * 1024 * 1024,
	})
	if err != nil {
		return nil, fmt.Errorf("store agent image: %w", err)
	}
	stored := *item
	stored.FileID, stored.ImageData = file.ID, nil
	return &stored, nil
}

func (s *Sessions) recordEvent(tx *change, ev *agentrun.Event, item *agentrun.Item, observed workspaceObservation) error {
	if ev.Type == agentrun.EventSessionUpdated {
		tx.row.NativeRef = stringValue(ev.NativeRef)
		return nil
	}
	if ev.Type == agentrun.EventBackgroundTask {
		return s.recordBackgroundTask(tx, ev.Task)
	}
	if !tx.row.ActiveTurnID.Valid {
		s.logger.WarnContext(tx.ctx, "discard event without running turn", "session_id", tx.row.ID, "type", ev.Type)
		return nil
	}
	turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
	if err != nil {
		return fmt.Errorf("read callback turn: %w", err)
	}
	switch ev.Type {
	case agentrun.EventTurnStarted:
		turn.NativeTurnRef = stringValue(ev.TurnRef)
		return saveTurn(tx, &turn)
	case agentrun.EventTurnCompleted:
		if err := s.recordWorkspaceObservation(tx, &turn, observed); err != nil {
			return err
		}
		return s.recordCompletion(tx, &turn, ev)
	case agentrun.EventItemStarted, agentrun.EventItemUpdated, agentrun.EventItemCompleted:
		return s.recordItem(tx, &turn, ev.Type, item)
	case agentrun.EventItemDelta:
		return tx.event(&turn, ev.Delta.ID, string(ev.Type), false, struct {
			Field agentrun.DeltaField `json:"field"`
			Text  string              `json:"text"`
		}{ev.Delta.Field, ev.Delta.Text})
	case agentrun.EventInteractionRequested:
		return tx.requestInteraction(&turn, ev.Interaction)
	case agentrun.EventInteractionResolved:
		return tx.providerResolved(ev.Interaction)
	case agentrun.EventSessionUpdated, agentrun.EventSessionFailed, agentrun.EventBackgroundTask:
		return nil
	default:
		return fmt.Errorf("unsupported agent event %q", ev.Type)
	}
}

func (s *Sessions) recordItem(tx *change, turn *db.Turn, typ agentrun.EventType, item *agentrun.Item) error {
	if item == nil {
		return errors.New("missing agent item")
	}
	if item.FileID != "" {
		if err := s.files.Retain(tx.ctx, item.FileID, sessionOwner(tx.row.ID)); err != nil {
			return fmt.Errorf("retain agent image: %w", err)
		}
	}
	final := typ == agentrun.EventItemCompleted
	if err := tx.event(turn, item.ID, string(typ), final, item); err != nil {
		return err
	}
	if final && item.Kind == agentrun.ItemAssistantText && item.Text != nil && *item.Text != "" {
		_, err := s.saveMessage(tx, turn, agentrun.RoleAssistant, "", &agentrun.SessionInput{Text: *item.Text}, false)
		return err
	}
	return nil
}

func (s *Sessions) recordCompletion(tx *change, turn *db.Turn, ev *agentrun.Event) error {
	if ev.TurnRef != "" {
		turn.NativeTurnRef = stringValue(ev.TurnRef)
	}
	if usage := ev.Usage; usage != nil {
		turn.InputTokens, turn.CachedInputTokens = intValue(usage.InputTokens), intValue(usage.CachedInputTokens)
		turn.OutputTokens, turn.ReasoningTokens = intValue(usage.OutputTokens), intValue(usage.ReasoningTokens)
		turn.CostUsd = sql.NullFloat64{Float64: usage.CostUSD, Valid: true}
		if usage.Context != nil {
			turn.ContextTokens, turn.ContextModel = intValue(usage.Context.UsedTokens), stringValue(usage.Context.Model)
			if usage.Context.LimitTokens != nil && *usage.Context.LimitTokens > 0 {
				turn.ContextLimit = intValue(*usage.Context.LimitTokens)
			}
		}
	}
	var reason *errs.Error
	if ev.TurnStatus == agentrun.TurnFailed {
		reason = agentrun.ErrProvider
		if ev.Failure != nil {
			reason = agentrun.FailureCode(ev.Failure)
			s.logger.WarnContext(tx.ctx, "agent turn failed", "turn_id", turn.ID, "error", ev.Failure)
		}
	}
	return s.completeTurn(tx, turn, ev.TurnStatus, reason, false)
}

func (s *Sessions) completeTurn(tx *change, turn *db.Turn, status agentrun.TurnStatus, failure *errs.Error, restart bool) error {
	if turn.Status != string(agentrun.TurnRunning) {
		return nil
	}
	recorded := interruptReason(turn)
	switch {
	case recorded != nil && (restart || status == agentrun.TurnInterrupted || (status == agentrun.TurnFailed && turn.InterruptRequestedAt.Valid)):
		status, failure = agentrun.TurnInterrupted, recorded
	case !restart && (status == agentrun.TurnInterrupted || (status == agentrun.TurnFailed && turn.InterruptRequestedAt.Valid)):
		status, failure = agentrun.TurnInterrupted, agentrun.ErrTurnInterrupted
	}
	turn.Status, turn.EndedAt = string(status), intValue(tx.now)
	if failure != nil {
		turn.ErrorCode, turn.ErrorMsg = intValue(int64(failure.Code())), stringValue(failure.Error())
	}
	tx.row.ActiveTurnID = sql.NullString{}
	if err := tx.event(turn, "", string(agentrun.EventTurnCompleted), true, turnResource(turn)); err != nil {
		return err
	}
	if !restart {
		if err := tx.cancelPending(turn.ID, false); err != nil {
			return err
		}
		s.afterTaskTurn(tx, turn)
		return s.afterQueueTurn(tx, turn)
	}
	return nil
}

func (s *Sessions) recoverCallback(ctx context.Context, id string, cause error) error {
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	s.logger.ErrorContext(ctx, "record agent callback failed", "session_id", id, "error", cause)
	err := s.change(writeCtx, id, true, func(tx *change) error {
		tx.row.Handle = sql.NullString{}
		if err := s.recoverQueueCallback(tx); err != nil {
			return err
		}
		if !tx.row.ActiveTurnID.Valid {
			return nil
		}
		turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
		if err != nil {
			return fmt.Errorf("read failed callback turn: %w", err)
		}
		return s.completeTurn(tx, &turn, agentrun.TurnFailed, errs.ErrInternal, false)
	})
	if isMissing(err) {
		return nil
	}
	return err
}

func (s *Sessions) recoverSession(tx *change) error {
	tx.row.Handle = sql.NullString{}
	if err := s.cancelBackgroundTasks(tx); err != nil {
		return err
	}
	pending, err := tx.q.PendingInteractions(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("read pending interactions to recover: %w", err)
	}
	for i := range pending {
		if err := tx.detachInteraction(&pending[i]); err != nil {
			return err
		}
	}
	if !tx.row.ActiveTurnID.Valid {
		return nil
	}
	turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
	if err != nil {
		return fmt.Errorf("read interrupted turn to recover: %w", err)
	}
	return s.completeTurn(tx, &turn, agentrun.TurnInterrupted, agentrun.ErrDaemonRestarted, true)
}

// Recover clears stale runtime state and detaches pending interactions.
func (s *Sessions) Recover(ctx context.Context, id string) ([]agentrun.SessionEvent, error) {
	var events []agentrun.SessionEvent
	err := s.change(ctx, id, false, func(tx *change) error {
		if err := s.recoverSession(tx); err != nil {
			return err
		}
		if err := s.recoverQueue(tx); err != nil {
			return err
		}
		events = tx.events
		return nil
	})
	return events, err
}
