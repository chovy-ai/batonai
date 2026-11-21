package agentconversationimpl

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (s *Service) onEvent(ctx context.Context, id string, event *agentrun.Event) (err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			err = safego.Recovered(recovered)
		}
		if err != nil {
			err = errors.Join(err, s.recoverCallback(ctx, id, err))
		}
	}()
	if event.Type == agentrun.EventSessionFailed {
		s.logger.WarnContext(ctx, "agent session failed", "conversation_id", id, "error", event.Failure)
		return nil
	}
	item, err := s.storeItemImage(ctx, event.Item)
	if err != nil {
		return err
	}
	err = s.change(ctx, id, func(tx *change) error {
		return s.recordEvent(tx, event, item)
	})
	if isMissing(err) {
		s.logger.WarnContext(ctx, "discard agent event for missing conversation", "conversation_id", id, "type", event.Type)
		return nil
	}
	return err
}

func (s *Service) storeItemImage(ctx context.Context, item *agentrun.Item) (*agentrun.Item, error) {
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

func (s *Service) recordEvent(tx *change, ev *agentrun.Event, item *agentrun.Item) error {
	if ev.Type == agentrun.EventSessionUpdated {
		tx.row.NativeRef = stringValue(ev.NativeRef)
		return nil
	}
	if !tx.row.ActiveTurnID.Valid {
		s.logger.WarnContext(tx.ctx, "discard event without running turn", "conversation_id", tx.row.ID, "type", ev.Type)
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
	case agentrun.EventSessionUpdated, agentrun.EventSessionFailed:
		return nil
	default:
		return fmt.Errorf("unsupported agent event %q", ev.Type)
	}
}

func (s *Service) recordItem(tx *change, turn *db.Turn, typ agentrun.EventType, item *agentrun.Item) error {
	if item == nil {
		return errors.New("missing agent item")
	}
	if item.FileID != "" {
		if err := s.files.Retain(tx.ctx, item.FileID, owner(tx.row.ID)); err != nil {
			return fmt.Errorf("retain agent image: %w", err)
		}
	}
	final := typ == agentrun.EventItemCompleted
	if err := tx.event(turn, item.ID, string(typ), final, item); err != nil {
		return err
	}
	if final && item.Kind == agentrun.ItemAssistantText && item.Text != nil && *item.Text != "" {
		_, err := s.saveMessage(tx, turn, biz.RoleAssistant, "", &biz.SubmitItem{Text: *item.Text}, false)
		return err
	}
	return nil
}

func (s *Service) recordCompletion(tx *change, turn *db.Turn, ev *agentrun.Event) error {
	if ev.TurnRef != "" {
		turn.NativeTurnRef = stringValue(ev.TurnRef)
	}
	if usage := ev.Usage; usage != nil {
		turn.InputTokens, turn.CachedInputTokens = intValue(usage.InputTokens), intValue(usage.CachedInputTokens)
		turn.OutputTokens, turn.ReasoningTokens = intValue(usage.OutputTokens), intValue(usage.ReasoningTokens)
		turn.CostUsd = sql.NullFloat64{Float64: usage.CostUSD, Valid: true}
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

func (s *Service) completeTurn(tx *change, turn *db.Turn, status agentrun.TurnStatus, failure *errs.Error, restart bool) error {
	if turn.Status != string(agentrun.TurnRunning) {
		return nil
	}
	if !restart && (status == agentrun.TurnInterrupted || (status == agentrun.TurnFailed && turn.InterruptRequestedAt.Valid)) {
		status, failure = agentrun.TurnInterrupted, biz.ErrTurnInterrupted
	}
	turn.Status, turn.EndedAt = string(status), intValue(tx.now)
	if failure != nil {
		turn.ErrorCode, turn.ErrorMsg = intValue(int64(failure.Code())), stringValue(failure.Error())
	}
	tx.row.ActiveTurnID, tx.summary = sql.NullString{}, true
	if err := tx.event(turn, "", string(agentrun.EventTurnCompleted), true, turnResource(turn)); err != nil {
		return err
	}
	if !restart {
		if err := tx.cancelPending(turn.ID, false); err != nil {
			return err
		}
	}
	if status == agentrun.TurnCompleted {
		return s.sendNext(tx)
	}
	if restart {
		return tx.pauseQueue(biz.ErrDaemonRestarted)
	}
	return tx.pauseQueue(biz.ErrQueuePaused)
}

func (s *Service) recoverCallback(ctx context.Context, id string, cause error) error {
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	s.logger.ErrorContext(ctx, "record agent callback failed", "conversation_id", id, "error", cause)
	err := s.change(writeCtx, id, func(tx *change) error {
		tx.row.SessionID = sql.NullString{}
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

// Starting clears stale session handles and recovers interrupted turns and pending interactions.
func (s *Service) Starting(ctx context.Context) error {
	rows, err := s.queries(ctx).RecoveryConversations(ctx)
	if err != nil {
		return fmt.Errorf("read conversations to recover: %w", err)
	}
	for i := range rows {
		if err := s.change(ctx, rows[i].ID, s.recoverConversation); err != nil {
			return fmt.Errorf("recover conversation: %w", err)
		}
	}
	return nil
}

func (s *Service) recoverConversation(tx *change) error {
	tx.row.SessionID = sql.NullString{}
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
		return tx.pauseQueue(biz.ErrDaemonRestarted)
	}
	turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
	if err != nil {
		return fmt.Errorf("read interrupted turn to recover: %w", err)
	}
	return s.completeTurn(tx, &turn, agentrun.TurnInterrupted, biz.ErrDaemonRestarted, true)
}
