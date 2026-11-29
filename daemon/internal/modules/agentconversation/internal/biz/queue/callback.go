package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// OnEvents folds session events into the owner transaction and schedules its committed pushes.
func (q *SubmissionQueue) OnEvents(ctx context.Context, conversationID string, events []contract.Event) error {
	if err := q.conv.Change(ctx, conversationID, func(u *conversation.ChangeUnit) error {
		return q.ApplyEvents(u, events)
	}); err != nil {
		return fmt.Errorf("apply conversation events: %w", err)
	}
	return nil
}

// RecoverAll recovers each conversation and its queue in a single transaction, then settles the
// entries of delegations that ended before the restart (9.3.27).
func (q *SubmissionQueue) RecoverAll(ctx context.Context) error {
	q.starting.Store(true)
	defer q.starting.Store(false)
	ids, err := q.recoveryIDs(ctx)
	if err != nil {
		return err
	}
	for _, id := range ids {
		if err := q.conv.Change(ctx, id, q.recoverConversation); err != nil {
			return fmt.Errorf("recover conversation: %w", err)
		}
	}
	if err := q.runtime.SettleDelegations(ctx); err != nil {
		return fmt.Errorf("settle delegations after restart: %w", err)
	}
	return nil
}

func (q *SubmissionQueue) applySessionEvent(u *conversation.ChangeUnit, event *contract.Event) error {
	switch event.Type {
	case contract.EventQueueUpdated:
		var state contract.Queue
		if err := json.Unmarshal(event.Payload, &state); err != nil {
			return fmt.Errorf("decode queue projection: %w", err)
		}
		count := int64(len(state.SubmissionIDs))
		u.Summary = u.Summary || count != u.Row.QueueCount
		u.Row.QueueCount = count
	case string(contract.EventTurnCompleted):
		return q.finishConversationTurn(u, event)
	case contract.EventMessageCreated:
		u.Summary = true
		var message contract.Message
		if err := json.Unmarshal(event.Payload, &message); err != nil {
			return fmt.Errorf("decode session message: %w", err)
		}
		u.Row.LastMessagePreview = conversation.Preview(message.Text, 160)
	case string(contract.EventInteractionReq), string(contract.EventInteractionRes):
		u.Summary = true
	case string(contract.EventItemStarted), string(contract.EventItemCompleted):
		var item struct {
			Kind contract.ItemKind `json:"kind"`
		}
		if err := json.Unmarshal(event.Payload, &item); err != nil {
			return fmt.Errorf("read item kind for conversation summary: %w", err)
		}
		u.Summary = u.Summary || item.Kind == contract.ItemBackgroundTask || item.Kind == contract.ItemDelegation
		if event.Type == string(contract.EventItemCompleted) && item.Kind == contract.ItemDelegation && q.waker != nil {
			if err := q.waker.WakeFromPayload(u, event.Payload); err != nil {
				return fmt.Errorf("wake parent for delegation: %w", err)
			}
		}
	}
	return nil
}

func (q *SubmissionQueue) finishConversationTurn(u *conversation.ChangeUnit, event *contract.Event) error {
	u.Summary = true
	var turn contract.Turn
	if err := json.Unmarshal(event.Payload, &turn); err != nil {
		return fmt.Errorf("decode completed turn: %w", err)
	}
	if turn.Status == contract.TurnCompleted {
		u.Row.CompletedTurnID = turn.ID
		u.Row.CompletionSeq = event.Seq
	}
	if turn.Status == contract.TurnCompleted {
		opened := false
		for i := range u.Events {
			opened = opened || u.Events[i].Type == string(contract.EventTurnStarted)
		}
		u.GenerateTitle = !opened
	}
	return nil
}

func (q *SubmissionQueue) recoveryIDs(ctx context.Context) ([]string, error) {
	ids := make(map[string]struct{})
	err := q.tx.InReadTx(ctx, func(ctx context.Context) error {
		sessions, err := q.runtime.ListRecoverable(ctx)
		if err != nil {
			return fmt.Errorf("list recoverable conversation sessions: %w", err)
		}
		for i := range sessions {
			ids[sessions[i].OwnerID] = struct{}{}
		}
		return nil
	})
	return slices.Sorted(maps.Keys(ids)), err
}

func (q *SubmissionQueue) recoverConversation(u *conversation.ChangeUnit) error {
	events, err := q.runtime.Recover(u.Ctx, u.Row.SessionID)
	if err != nil {
		return fmt.Errorf("recover session state: %w", err)
	}
	return q.ApplyEvents(u, events)
}

// applyOpenedTurn updates only conversation-owned presentation state. The caller
// invokes it after submission/queue events so the initial title keeps its sequence.
func (q *SubmissionQueue) applyOpenedTurn(u *conversation.ChangeUnit, turn *contract.Turn, message *contract.Message) error {
	u.Row.LastMessagePreview = conversation.Preview(message.Text, 160)
	u.Row.LastTurnSentAt, u.Row.HasLastTurnSentAt = message.CreatedAt.UnixMilli(), true
	u.Summary = true
	if turn.Index != 1 || u.Row.Title != "" || u.Row.TitleState != "" {
		return nil
	}
	title := conversation.Preview(message.Text, 60)
	if title == "" {
		return nil
	}
	u.Row.Title, u.Row.TitleState = title, conversation.TitleInitial
	if err := u.Event(contract.EventConversationUpdated, contract.ConversationPatch{Title: &title}); err != nil {
		return fmt.Errorf("append initial title event: %w", err)
	}
	return nil
}

// ApplyEvents projects returned or observed runtime events onto the current owner row.
// It never reenters Change for this row, so delegation wake cannot overwrite outer changes.
func (q *SubmissionQueue) ApplyEvents(u *conversation.ChangeUnit, events []contract.Event) error {
	u.Events = append(u.Events, events...)
	for i := range events {
		if err := q.applySessionEvent(u, &events[i]); err != nil {
			return err
		}
	}
	return q.applyOpenedEvents(u, events)
}

func (q *SubmissionQueue) applyOpenedEvents(u *conversation.ChangeUnit, events []contract.Event) error {
	messages := make(map[string]contract.Message)
	for i := range events {
		event := &events[i]
		if event.Type == contract.EventMessageCreated {
			var message contract.Message
			if err := json.Unmarshal(event.Payload, &message); err != nil {
				return fmt.Errorf("decode opened message: %w", err)
			}
			if message.Role == contract.RoleUser && !message.Steered {
				messages[message.TurnID] = message
			}
		}
	}
	for i := range events {
		event := &events[i]
		if event.Type != string(contract.EventTurnStarted) {
			continue
		}
		var turn contract.Turn
		if err := json.Unmarshal(event.Payload, &turn); err != nil {
			return fmt.Errorf("decode opened turn: %w", err)
		}
		if message, ok := messages[turn.ID]; ok {
			if err := q.applyOpenedTurn(u, &turn, &message); err != nil {
				return err
			}
		}
	}
	return nil
}
