package agentconversationimpl

import (
	"context"
	"encoding/json"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// MarkCompletionRead advances the receipt only through the successful result shown by the caller.
func (s *Service) MarkCompletionRead(ctx context.Context, id string, shown biz.CompletionPosition) error {
	if shown.TurnID == "" || shown.Seq <= 0 {
		return errs.ErrInvalidArgument
	}
	return s.change(ctx, id, func(tx *change) error {
		if shown.Seq > tx.row.CompletionSeq {
			return errs.ErrInvalidArgument
		}
		if err := s.verifyCompletion(tx, shown); err != nil {
			return err
		}
		if shown.Seq > tx.row.ReadCompletionSeq {
			tx.row.ReadCompletionSeq = shown.Seq
			tx.summary = true
		}
		return nil
	})
}

func (s *Service) verifyCompletion(tx *change, shown biz.CompletionPosition) error {
	if shown.Seq == tx.row.CompletionSeq && shown.TurnID == tx.row.CompletedTurnID.String {
		return nil
	}
	page, err := s.agents.ListEvents(tx.ctx, tx.row.SessionID, shown.Seq-1, 1)
	if err != nil {
		return fmt.Errorf("verify conversation completion: %w", err)
	}
	if len(page.Events) == 0 {
		return errs.ErrInvalidArgument
	}
	event := &page.Events[0]
	if event.Seq != shown.Seq || event.TurnID != shown.TurnID || event.Type != string(agentrun.EventTurnCompleted) {
		return errs.ErrInvalidArgument
	}
	var turn biz.Turn
	if err := json.Unmarshal(event.Payload, &turn); err != nil {
		return fmt.Errorf("decode conversation completion: %w", err)
	}
	if turn.Status != agentrun.TurnCompleted {
		return errs.ErrInvalidArgument
	}
	return nil
}
