package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

func (s *Sessions) stopTurn(ctx context.Context, id, turnID, session string) error {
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

func (s *Sessions) tryInterrupt(ctx context.Context, session string) error {
	if session == "" {
		return agentrun.ErrUnknownSession
	}
	if err := s.runtime.Interrupt(ctx, session); err != nil {
		return fmt.Errorf("request provider interrupt: %w", err)
	}
	return nil
}

func (s *Sessions) finishInterrupt(ctx context.Context, id, turnID string) error {
	row, _, ok, err := s.runningTurn(ctx, id, turnID)
	if err != nil || !ok {
		return err
	}
	err = s.tryInterrupt(ctx, row.Handle.String)
	if !noRunning(err) {
		return err
	}
	missing := errors.Is(err, agentrun.ErrUnknownSession)
	err = s.change(ctx, id, true, func(tx *change) error {
		if !active(&tx.row, turnID) {
			return nil
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to finish interrupt: %w", err)
		}
		if missing {
			tx.row.Handle = sql.NullString{}
		}
		return s.completeTurn(tx, &turn, agentrun.TurnInterrupted, agentrun.ErrTurnInterrupted, false)
	})
	if isMissing(err) {
		return nil
	}
	return err
}

func noRunning(err error) bool {
	return errors.Is(err, agentrun.ErrUnknownSession) || errors.Is(err, agentrun.ErrNoRunningTurn)
}

// Steer delivers input before recording its message and notifying the session owner.
func (s *Sessions) Steer(ctx context.Context, id, turnID string, request *agentrun.SessionInput) (agentrun.Message, error) {
	if store.InWriteTx(ctx) {
		return agentrun.Message{}, fmt.Errorf("steer agent turn: %w", store.ErrInWriteTx)
	}
	if request.Launch != nil || request.Context != "" {
		return agentrun.Message{}, fmt.Errorf("steer agent turn with launch or context: %w", agentrun.ErrInvalid)
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return agentrun.Message{}, err
	}
	if turnID == "" || !active(&row, turnID) || !row.Handle.Valid {
		return agentrun.Message{}, agentrun.ErrNoRunningTurn
	}
	input := *request
	in, err := s.input(ctx, &input)
	if err != nil {
		return agentrun.Message{}, err
	}
	if err := s.runtime.Steer(ctx, row.Handle.String, &in); err != nil {
		if noRunning(err) {
			return agentrun.Message{}, fmt.Errorf("steer agent turn: %w: %w", agentrun.ErrNoRunningTurn, err)
		}
		return agentrun.Message{}, fmt.Errorf("steer agent turn: %w: %w", agentrun.FailureCode(err), err)
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	var out agentrun.Message
	err = s.change(ctx, id, true, func(tx *change) error {
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read steered turn: %w", err)
		}
		if err := s.retainFiles(tx, &input); err != nil {
			return err
		}
		out, err = s.saveMessage(tx, &turn, agentrun.RoleUser, "", &input, true)
		return err
	})
	return out, err
}

// Interrupt records interrupt intent before delivering it to the provider. With stopChildren it
// also stops delegated children whose task turn is still running.
func (s *Sessions) Interrupt(ctx context.Context, id, turnID string, stopChildren bool) (agentrun.Followup, error) {
	var handle string
	var children []childStop
	err := s.change(ctx, id, false, func(tx *change) error {
		if turnID == "" || !active(&tx.row, turnID) {
			return agentrun.ErrNoRunningTurn
		}
		turn, err := tx.q.GetTurn(tx.ctx, turnID)
		if err != nil {
			return fmt.Errorf("read turn to interrupt: %w", err)
		}
		turn.InterruptRequestedAt = intValue(tx.now)
		handle = tx.row.Handle.String
		if err := saveTurn(tx, &turn); err != nil {
			return err
		}
		if !stopChildren {
			return nil
		}
		children, err = s.markChildren(tx)
		return err
	})
	if err != nil {
		return nil, err
	}
	return func(ctx context.Context) error {
		if store.InWriteTx(ctx) {
			return fmt.Errorf("deliver session interrupt: %w", store.ErrInWriteTx)
		}
		return errors.Join(s.stopTurn(ctx, id, turnID, handle), s.stopChildren(ctx, children))
	}, nil
}
