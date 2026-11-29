package conversation

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// Automatic title lifecycle states persisted in conversation.title_state.
const (
	TitleInitial   = "initial"
	TitleManual    = "manual"
	TitleGenerated = "generated"
	TitleFailed    = "failed"
)

// AutomaticTitlePending reports whether a conversation is eligible for background title generation.
func AutomaticTitlePending(row *Record) bool {
	return row.TitleState == TitleInitial && !row.Archived
}

// ScheduleTitle enqueues background title generation for an eligible conversation.
func (m *Manager) ScheduleTitle(ctx context.Context, id, sessionID string) {
	m.runtime.ScheduleTitle(ctx, &RuntimeTitleJob{
		SessionID: sessionID,
		Eligible: func(ctx context.Context) (bool, error) {
			row, err := m.ReadRecord(ctx, id)
			if errors.Is(err, contract.ErrNotFound) {
				return false, nil
			}
			if err != nil {
				return false, err
			}
			states, err := m.runtime.QueueStates(ctx, []string{row.SessionID})
			if err != nil {
				return false, fmt.Errorf("read title queue state: %w", err)
			}
			state := states[row.SessionID]
			return AutomaticTitlePending(&row) && (state.QueuedCount == 0 || state.Paused), nil
		},
		Complete: func(ctx context.Context, title string) error {
			err := m.Change(ctx, id, func(u *ChangeUnit) error {
				if !AutomaticTitlePending(&u.Row) {
					return nil
				}
				if title == "" {
					u.Row.TitleState = TitleFailed
					return nil
				}
				u.Row.TitleState = TitleGenerated
				u.Row.Title = title
				u.Summary, u.KeepRecency = true, true
				return u.Event(contract.EventConversationUpdated, contract.ConversationPatch{Title: &title})
			})
			if errors.Is(err, contract.ErrNotFound) {
				return nil
			}
			return err
		},
	})
}
