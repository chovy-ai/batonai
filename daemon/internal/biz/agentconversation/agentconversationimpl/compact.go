package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// CompactConversation opens one provider maintenance turn without adding a user-authored message.
func (s *Service) CompactConversation(ctx context.Context, id, requestID string) (string, error) {
	if requestID == "" || len(requestID) > 128 {
		return "", errs.ErrInvalidArgument
	}
	var turnID string
	err := s.change(ctx, id, func(tx *change) error {
		var err error
		turnID, err = tx.q.FindCompaction(tx.ctx, db.FindCompactionParams{ConversationID: id, ClientRequestID: requestID})
		if err == nil {
			return nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("read compact request receipt: %w", err)
		}
		result, err := s.startCompaction(tx)
		if err != nil {
			return err
		}
		turnID = result.Turn.ID
		if err := tx.q.RecordCompaction(tx.ctx, db.RecordCompactionParams{ConversationID: id, ClientRequestID: requestID, TurnID: turnID}); err != nil {
			return fmt.Errorf("record compact request receipt: %w", err)
		}
		return nil
	})
	return turnID, err
}

func (s *Service) startCompaction(tx *change) (agentrun.SendResult, error) {
	if tx.row.Archived != 0 {
		return agentrun.SendResult{}, biz.ErrArchived
	}
	session, err := tx.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return agentrun.SendResult{}, fmt.Errorf("read session for compaction: %w", err)
	}
	if !session.HasNativeState || session.ActiveTurnID != "" || tx.row.QueuePriorityTarget.Valid {
		return agentrun.SendResult{}, biz.ErrCompactionUnavailable
	}
	// The same launch as ordinary turns, or the changed fingerprint would restart the provider.
	started, err := tx.agents.Send(tx.ctx, tx.row.SessionID, &agentrun.SessionInput{
		Text: "/compact", Compact: true, Launch: s.delegationLaunch(&tx.row, &session),
	})
	if err != nil {
		return agentrun.SendResult{}, fmt.Errorf("start context compaction: %w", err)
	}
	tx.events = append(tx.events, started.Events...)
	tx.summary, tx.dispatch = true, started.Followup
	return started, nil
}
