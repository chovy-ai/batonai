package agentconversationimpl

import (
	"context"
	"errors"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
)

const (
	titleInitial   = "initial"
	titleManual    = "manual"
	titleGenerated = "generated"
	titleFailed    = "failed"
)

func automaticTitlePending(row *db.Conversation) bool {
	return row.TitleState == titleInitial && row.Archived == 0
}

func (s *Service) scheduleTitle(ctx context.Context, id, sessionID string) {
	s.agents.ScheduleTitle(ctx, &agentrun.TitleJob{
		SessionID: sessionID,
		Eligible: func(ctx context.Context) (bool, error) {
			row, err := s.read(ctx, id)
			if errors.Is(err, biz.ErrNotFound) {
				return false, nil
			}
			return err == nil && automaticTitlePending(&row) && (row.QueueCount == 0 || row.QueuePaused != 0), err
		},
		Complete: func(ctx context.Context, title string) error {
			err := s.change(ctx, id, func(tx *change) error {
				if !automaticTitlePending(&tx.row) {
					return nil
				}
				if title == "" {
					tx.row.TitleState = titleFailed
					return nil
				}
				tx.row.TitleState = titleGenerated
				tx.row.Title = title
				tx.summary, tx.keepRecency = true, true
				return tx.event(biz.EventConversationUpdated, biz.ConversationPatch{Title: &title})
			})
			if errors.Is(err, biz.ErrNotFound) {
				return nil
			}
			return err
		},
	})
}
