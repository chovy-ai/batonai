package agentrunimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/shared/errs"
)

const maxEntryTitle = 200

// childStop names a child turn whose interrupt intent was recorded and must be delivered after commit.
type childStop struct{ id, turnID string }

// CreateChild writes a delegated child session and the parent's entry item in the caller's transaction.
// The parent must be a main session with a running turn that has no interrupt request.
func (s *Sessions) CreateChild(ctx context.Context, input *agentrun.CreateInput) (agentrun.CreateResult, error) {
	if input == nil || input.Parent == nil || input.Parent.SessionID == "" || strings.TrimSpace(input.Parent.Title) == "" {
		return agentrun.CreateResult{}, fmt.Errorf("create child session without parent or title: %w", agentrun.ErrInvalid)
	}
	childID, err := s.id()
	if err != nil {
		return agentrun.CreateResult{}, err
	}
	itemID, err := s.id()
	if err != nil {
		return agentrun.CreateResult{}, err
	}
	var result agentrun.CreateResult
	err = s.change(ctx, input.Parent.SessionID, true, func(tx *change) error {
		if agentrun.SessionKind(tx.row.Kind) != agentrun.SessionMain {
			return fmt.Errorf("parent is a child session: %w", agentrun.ErrInvalid)
		}
		if !tx.row.ActiveTurnID.Valid {
			return agentrun.ErrNoRunningTurn
		}
		turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
		if err != nil {
			return fmt.Errorf("read parent turn: %w", err)
		}
		if turn.InterruptRequestedAt.Valid {
			return agentrun.ErrNoRunningTurn
		}
		if err := writeChild(tx, &turn, input, childID, itemID); err != nil {
			return err
		}
		child, err := s.Get(tx.ctx, childID)
		if err != nil {
			return err
		}
		result = agentrun.CreateResult{Session: child}
		return nil
	})
	if err != nil {
		return agentrun.CreateResult{}, fmt.Errorf("create child session: %w", err)
	}
	return result, nil
}

// CancelChild records cancellation of the specified task turn and returns delivery.
func (s *Sessions) CancelChild(ctx context.Context, parentID, childID, turnID string) (agentrun.Followup, error) {
	var stop childStop
	err := s.change(ctx, childID, false, func(tx *change) error {
		if tx.row.ParentSessionID.String != parentID || agentrun.SessionKind(tx.row.Kind) != agentrun.SessionDelegation {
			return fmt.Errorf("session is not a delegated child of %s: %w", parentID, agentrun.ErrInvalid)
		}
		if turnID == "" || tx.row.ActiveTurnID.String != turnID {
			return agentrun.ErrNoRunningTurn
		}
		found, ok, err := markChildStop(tx, &tx.row)
		if err != nil {
			return err
		}
		if !ok {
			return agentrun.ErrNoRunningTurn
		}
		stop = found
		return nil
	})
	if err != nil {
		return nil, err
	}
	return func(ctx context.Context) error {
		if store.InWriteTx(ctx) {
			return fmt.Errorf("deliver child cancellation: %w", store.ErrInWriteTx)
		}
		// A delayed model cancellation must never reach a subsequent user turn.
		// Provider sends use the same job key; check the turn again in that job.
		s.enqueue(ctx, stop.id, func(ctx context.Context) error { return s.finishInterrupt(ctx, stop.id, stop.turnID) })
		return nil
	}, nil
}

// markChildStop marks the already verified current child turn.
func markChildStop(tx *change, child *db.Session) (childStop, bool, error) {
	if !child.ActiveTurnID.Valid {
		return childStop{}, false, nil
	}
	turn, err := tx.q.GetTurn(tx.ctx, child.ActiveTurnID.String)
	if err != nil {
		return childStop{}, false, fmt.Errorf("read child turn: %w", err)
	}
	if !turn.InterruptRequestedAt.Valid {
		turn.InterruptRequestedAt = intValue(tx.now)
	}
	turn.InterruptCode = intValue(int64(agentrun.ErrCancelledByParent.Code()))
	if err := saveTurn(tx, &turn); err != nil {
		return childStop{}, false, err
	}
	return childStop{id: child.ID, turnID: turn.ID}, true, nil
}

// interruptReason replaces the generic interrupt reason with one recorded on the turn.
func interruptReason(turn *db.Turn) *errs.Error {
	if turn.InterruptCode.Valid && turn.InterruptCode.Int64 == int64(agentrun.ErrCancelledByParent.Code()) {
		return agentrun.ErrCancelledByParent
	}
	return nil
}

// writeChild inserts the child and an immutable completed delegation entry.
func writeChild(tx *change, turn *db.Turn, input *agentrun.CreateInput, childID, itemID string) error {
	if err := tx.q.InsertSession(tx.ctx, db.InsertSessionParams{
		ID: childID, OwnerKind: input.Owner.Kind, OwnerID: input.Owner.ID, Provider: string(input.Provider),
		Cwd: input.Cwd, Home: stringValue(input.Home), Model: stringValue(input.Settings.Model),
		ReasoningEffort: stringValue(input.Settings.ReasoningEffort), ServiceTier: stringValue(input.Settings.ServiceTier),
		PermissionMode: string(input.Settings.PermissionMode), Instructions: stringValue(input.Instructions),
		Kind: string(agentrun.SessionDelegation), ParentSessionID: stringValue(tx.row.ID), ParentItemID: stringValue(itemID),
		CreatedAt: tx.now, UpdatedAt: tx.now,
	}); err != nil {
		return fmt.Errorf("insert child session: %w", err)
	}
	title := adapter.Truncate(strings.TrimSpace(input.Parent.Title), maxEntryTitle)
	owner := input.Owner
	item := agentrun.Item{
		ID: itemID, Kind: agentrun.ItemDelegation, Status: agentrun.ItemCompleted,
		Text: &title, SessionID: childID, Owner: &owner, Provider: input.Provider,
	}
	if err := agentrun.ValidateItem(&item); err != nil {
		return fmt.Errorf("validate delegation entry: %w", err)
	}
	// Final, so a reloaded ended turn still shows the entry while the child runs.
	return tx.event(turn, itemID, string(agentrun.EventItemCompleted), true, &item)
}

// AddChildEntry appends a completed locator for an existing child to the active parent turn.
func (s *Sessions) AddChildEntry(ctx context.Context, parentID, childID string) error {
	return s.change(ctx, parentID, true, func(tx *change) error {
		if tx.row.Kind != string(agentrun.SessionMain) || !tx.row.ActiveTurnID.Valid {
			return agentrun.ErrNoRunningTurn
		}
		turn, err := tx.q.GetTurn(tx.ctx, tx.row.ActiveTurnID.String)
		if err != nil {
			return fmt.Errorf("read parent turn: %w", err)
		}
		if turn.InterruptRequestedAt.Valid {
			return agentrun.ErrNoRunningTurn
		}
		child, err := s.read(tx.ctx, childID)
		if err != nil {
			return err
		}
		if child.Kind != string(agentrun.SessionDelegation) || child.ParentSessionID.String != parentID {
			return agentrun.ErrInvalid
		}
		original, err := tx.q.FirstItemEvent(tx.ctx, db.FirstItemEventParams{SessionID: parentID, ItemID: child.ParentItemID})
		if err != nil {
			return fmt.Errorf("read original child entry: %w", err)
		}
		var item agentrun.Item
		if err := json.Unmarshal([]byte(original.Payload), &item); err != nil {
			return fmt.Errorf("decode original child entry: %w", err)
		}
		item.ID, err = s.id()
		if err != nil {
			return err
		}
		item.Status, item.Error = agentrun.ItemCompleted, nil
		return tx.event(&turn, item.ID, string(agentrun.EventItemCompleted), true, &item)
	})
}
