package agentconversationimpl

import (
	"context"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Steer sends input to the running turn. The session observer publishes the accepted message.
func (s *Service) Steer(ctx context.Context, id, text string) (biz.Message, error) {
	item, err := decodeUserItem(text)
	if err != nil {
		return biz.Message{}, err
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.Message{}, err
	}
	session, err := s.agents.Get(ctx, row.SessionID)
	if err != nil {
		return biz.Message{}, fmt.Errorf("read session for steer: %w", err)
	}
	prefix, err := s.conversationReferencePrefix(ctx, item.References)
	if err != nil {
		return biz.Message{}, err
	}
	message, err := s.agents.Steer(ctx, row.SessionID, session.ActiveTurnID, &agentrun.SessionInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, PromptPrefix: prefix,
	})
	if err != nil {
		return biz.Message{}, fmt.Errorf("steer conversation turn: %w", err)
	}
	return message, nil
}

// StopBackgroundTasks stops provider jobs independently of the conversation's foreground turn.
func (s *Service) StopBackgroundTasks(ctx context.Context, id string) error {
	row, err := s.read(ctx, id)
	if err != nil {
		return err
	}
	if err := s.agents.StopBackgroundTasks(ctx, row.SessionID); err != nil {
		return fmt.Errorf("stop conversation background tasks: %w", err)
	}
	return nil
}

// InterruptTurn holds the waiting queue and records the interrupt in the same transaction.
func (s *Service) InterruptTurn(ctx context.Context, id, turnID string) error {
	var deliver agentrun.Followup
	err := s.change(ctx, id, func(tx *change) error {
		if tx.row.QueuePriorityTarget.Valid {
			return biz.ErrQueueTransition
		}
		var err error
		deliver, err = s.agents.Interrupt(tx.ctx, tx.row.SessionID, turnID, true) // the user stop also stops running delegations (9.3.27)
		if err != nil {
			return fmt.Errorf("request session interrupt: %w", err)
		}
		return tx.holdQueue()
	})
	if err != nil {
		return err
	}
	return deliver(ctx)
}
