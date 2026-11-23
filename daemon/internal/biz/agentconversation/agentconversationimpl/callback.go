package agentconversationimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// OnEvents folds session events into the owner transaction and schedules its committed pushes.
func (s *Service) OnEvents(ctx context.Context, session *agentrun.Session, events []agentrun.SessionEvent) error {
	return s.change(ctx, session.Owner.ID, func(tx *change) error {
		tx.events = append(tx.events, events...)
		for i := range events {
			if err := s.applySessionEvent(tx, &events[i]); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Service) applySessionEvent(tx *change, event *agentrun.SessionEvent) error {
	switch event.Type {
	case string(agentrun.EventTurnCompleted):
		return s.finishConversationTurn(tx, event)
	case biz.EventMessageCreated:
		tx.summary = true
		var message biz.Message
		if err := json.Unmarshal(event.Payload, &message); err != nil {
			return fmt.Errorf("decode session message: %w", err)
		}
		tx.row.LastMessagePreview = preview(message.Text, 160)
	case string(agentrun.EventInteractionRequested), string(agentrun.EventInteractionResolved):
		tx.summary = true
	case string(agentrun.EventItemStarted), string(agentrun.EventItemCompleted):
		var item struct {
			Kind agentrun.ItemKind `json:"kind"`
		}
		if err := json.Unmarshal(event.Payload, &item); err != nil {
			return fmt.Errorf("read item kind for conversation summary: %w", err)
		}
		tx.summary = tx.summary || item.Kind == agentrun.ItemBackgroundTask || item.Kind == agentrun.ItemDelegation
		if entry, ok := decodeEntry(event.Payload); ok && event.Type == string(agentrun.EventItemCompleted) {
			return s.wakeParent(tx, &entry)
		}
	}
	return nil
}

func (s *Service) finishConversationTurn(tx *change, event *agentrun.SessionEvent) error {
	tx.summary = true
	var turn biz.Turn
	if err := json.Unmarshal(event.Payload, &turn); err != nil {
		return fmt.Errorf("decode completed turn: %w", err)
	}
	if turn.Status == agentrun.TurnCompleted {
		tx.row.CompletedTurnID = stringValue(turn.ID)
		tx.row.CompletionSeq = event.Seq
	}
	if tx.row.QueuePriorityTarget.Valid {
		if tx.row.QueuePriorityReady != 0 && tx.row.QueuePriorityTurn.String == turn.ID {
			return s.dispatchPriority(tx)
		}
		return nil
	}
	if turn.Status == agentrun.TurnCompleted {
		if err := s.sendNext(tx); err != nil {
			return err
		}
		tx.generateTitle = tx.dispatch == nil && automaticTitlePending(&tx.row)
		return nil
	}
	return tx.pauseQueue(biz.ErrQueuePaused)
}

// Starting recovers each conversation and its queue in a single transaction, then settles the
// entries of delegations that ended before the restart (9.3.27).
func (s *Service) Starting(ctx context.Context) error {
	s.starting.Store(true)
	defer s.starting.Store(false)
	ids, err := s.recoveryIDs(ctx)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := s.change(ctx, id, s.recoverConversation); err != nil {
			return fmt.Errorf("recover conversation: %w", err)
		}
	}
	if err := s.agents.SettleDelegations(ctx); err != nil {
		return fmt.Errorf("settle delegations after restart: %w", err)
	}
	return nil
}

func (s *Service) recoveryIDs(ctx context.Context) ([]string, error) {
	ids := make(map[string]struct{})
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		sessions, err := s.agents.ListRecoverable(ctx, ownerKind)
		if err != nil {
			return fmt.Errorf("list recoverable conversation sessions: %w", err)
		}
		for i := range sessions {
			ids[sessions[i].Owner.ID] = struct{}{}
		}
		rows, err := s.queries(ctx).ConversationsWithQueue(ctx)
		if err != nil {
			return fmt.Errorf("read conversations with queued submissions: %w", err)
		}
		for i := range rows {
			ids[rows[i].ID] = struct{}{}
		}
		return nil
	})
	return slices.Sorted(maps.Keys(ids)), err
}

func (s *Service) recoverConversation(tx *change) error {
	events, err := s.agents.Recover(tx.ctx, tx.row.SessionID)
	if err != nil {
		return fmt.Errorf("recover session state: %w", err)
	}
	tx.events = append(tx.events, events...)
	tx.summary = len(events) > 0 || tx.row.QueueCount > 0
	if tx.row.QueuePriorityTarget.Valid {
		tx.clearPriority()
		tx.row.QueuePaused = 0
	}
	return tx.pauseQueue(agentrun.ErrDaemonRestarted)
}
