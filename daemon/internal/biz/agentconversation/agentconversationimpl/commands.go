package agentconversationimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Steer passes input to a running turn, and records it only after provider acceptance.
func (s *Service) Steer(ctx context.Context, id, text string) (biz.Message, error) {
	item, err := decodeItem(text)
	if err != nil {
		return biz.Message{}, err
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.Message{}, err
	}
	if !row.ActiveTurnID.Valid || !row.SessionID.Valid {
		return biz.Message{}, biz.ErrNoRunningTurn
	}
	in, err := s.input(ctx, &item)
	if err != nil {
		return biz.Message{}, err
	}
	err = s.agents.Steer(ctx, row.SessionID.String, &in)
	if noRunning(err) {
		return biz.Message{}, fmt.Errorf("steer agent turn: %w: %w", biz.ErrNoRunningTurn, err)
	}
	if err != nil {
		return biz.Message{}, fmt.Errorf("steer agent turn: %w: %w", agentrun.FailureCode(err), err)
	}
	return s.recordSteer(ctx, id, row.ActiveTurnID.String, &item)
}

func (s *Service) recordSteer(ctx context.Context, id, turnID string, item *biz.SubmitItem) (biz.Message, error) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	var message biz.Message
	err := s.change(ctx, id, func(tx *change) error {
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read steered turn: %w", err)
		}
		if err := s.retainFiles(tx, item); err != nil {
			return err
		}
		message, err = s.saveMessage(tx, &turn, biz.RoleUser, "", item, true)
		return err
	})
	return message, err
}

// InterruptTurn persists interrupt intent before asking the provider to stop.
func (s *Service) InterruptTurn(ctx context.Context, id, turnID string) error {
	var session string
	err := s.change(ctx, id, func(tx *change) error {
		if turnID == "" || !active(&tx.row, turnID) {
			return biz.ErrNoRunningTurn
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to interrupt: %w", err)
		}
		turn.InterruptRequestedAt = intValue(tx.now)
		session = tx.row.SessionID.String
		return saveTurn(tx, &turn)
	})
	if err != nil {
		return err
	}
	return s.stopTurn(ctx, id, turnID, session)
}

func (s *Service) stopTurn(ctx context.Context, id, turnID, session string) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	err := s.tryInterrupt(ctx, session)
	if noRunning(err) {
		s.enqueue(ctx, id, func(ctx context.Context) error {
			return s.finishInterrupt(ctx, id, turnID)
		})
		return nil
	}
	if err != nil {
		return fmt.Errorf("interrupt agent turn: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}

func (s *Service) tryInterrupt(ctx context.Context, session string) error {
	if session == "" {
		return agentrun.ErrUnknownSession
	}
	if err := s.agents.Interrupt(ctx, session); err != nil {
		return fmt.Errorf("request provider interrupt: %w", err)
	}
	return nil
}

func (s *Service) finishInterrupt(ctx context.Context, id, turnID string) error {
	row, _, ok, err := s.runningTurn(ctx, id, turnID)
	if err != nil || !ok {
		return err
	}
	err = s.tryInterrupt(ctx, row.SessionID.String)
	if !noRunning(err) {
		return err
	}
	missing := errors.Is(err, agentrun.ErrUnknownSession)
	err = s.change(ctx, id, func(tx *change) error {
		if !active(&tx.row, turnID) {
			return nil
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to finish interrupt: %w", err)
		}
		if missing {
			tx.row.SessionID = sql.NullString{}
		}
		return s.completeTurn(tx, &turn, agentrun.TurnInterrupted, biz.ErrTurnInterrupted, false)
	})
	if isMissing(err) {
		return nil
	}
	return err
}

func noRunning(err error) bool {
	return errors.Is(err, agentrun.ErrUnknownSession) || errors.Is(err, agentrun.ErrNoRunningTurn)
}
