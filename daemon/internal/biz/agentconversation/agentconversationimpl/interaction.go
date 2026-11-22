package agentconversationimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// AnswerInteraction adds the user's answer to the conversation and delivers it after commit.
func (s *Service) AnswerInteraction(ctx context.Context, id, interactionID string, status agentrun.InteractionStatus, jsonAnswer string) error {
	response := agentrun.Response{Status: status}
	if err := json.Unmarshal([]byte(jsonAnswer), &response); err != nil {
		return fmt.Errorf("decode interaction answer: %w: %w", biz.ErrInvalidAnswer, err)
	}
	var followup agentrun.Followup
	err := s.change(ctx, id, func(tx *change) error {
		result, err := s.agents.Answer(tx.ctx, tx.row.SessionID, interactionID, response)
		switch {
		case errors.Is(err, agentrun.ErrInteractionClosed):
			return biz.ErrInteractionNotPending
		case errors.Is(err, agentrun.ErrInvalidResponse):
			return biz.ErrInvalidAnswer
		case err != nil:
			return fmt.Errorf("record session answer: %w", err)
		}
		tx.events = append(tx.events, result.Events...)
		tx.summary = true
		followup = result.Followup
		if len(result.DetachedInteractions) != 0 {
			return s.continueDetached(tx, result.DetachedInteractions)
		}
		return nil
	})
	if err != nil || followup == nil {
		return err
	}
	return followup(ctx)
}

func (s *Service) continueDetached(tx *change, interactions []agentrun.SessionInteraction) error {
	if tx.row.QueuePriorityTarget.Valid {
		return biz.ErrQueueTransition
	}
	var text strings.Builder
	ids := make([]string, 0, len(interactions))
	for i := range interactions {
		interaction := &interactions[i]
		ids = append(ids, interaction.ID)
		switch interaction.Kind {
		case agentrun.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n",
				interaction.Request, interaction.Status, interaction.Answer)
		case agentrun.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n",
				interaction.Request, interaction.Answer)
		}
	}
	item := biz.SubmitItem{Text: text.String(), Files: []biz.FileRef{}, Paths: []biz.PathRef{}}
	submission, err := s.enqueueSubmission(tx, &item, requestReceipt{})
	if err != nil {
		return err
	}
	_, err = s.openTurn(tx, &submission, &item, ids)
	return err
}
