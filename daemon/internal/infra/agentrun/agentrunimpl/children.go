package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

const maxEntryTitle = 200

// childStop names a child turn whose interrupt intent was recorded and must be delivered after commit.
type childStop struct{ id, turnID, handle string }

// CreateChild writes a delegated child session and the parent's entry item in the caller's transaction.
// The parent must be a main session with a running turn that has no interrupt request.
func (s *Sessions) CreateChild(ctx context.Context, input *agentrun.CreateInput) (agentrun.CreateResult, error) {
	if input.Parent == nil || input.Parent.SessionID == "" || strings.TrimSpace(input.Parent.Title) == "" {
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
	err = s.change(ctx, input.Parent.SessionID, false, func(tx *change) error {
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
		result = agentrun.CreateResult{Session: child, ParentEvents: tx.events}
		return nil
	})
	if err != nil {
		return agentrun.CreateResult{}, fmt.Errorf("create child session: %w", err)
	}
	return result, nil
}

// CancelChild records the parent's cancel on the child's first turn and returns the delivery.
func (s *Sessions) CancelChild(ctx context.Context, parentID, childID string) (agentrun.Followup, error) {
	var stop childStop
	err := s.change(ctx, childID, false, func(tx *change) error {
		if tx.row.ParentSessionID.String != parentID || agentrun.SessionKind(tx.row.Kind) != agentrun.SessionDelegation {
			return fmt.Errorf("session is not a delegated child of %s: %w", parentID, agentrun.ErrInvalid)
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
		return s.stopTurn(ctx, stop.id, stop.turnID, stop.handle)
	}, nil
}

// markChildren records interrupt intent on every delegated child of tx's session whose task is still running.
func (s *Sessions) markChildren(tx *change) ([]childStop, error) {
	children, err := tx.q.ChildSessions(tx.ctx, sql.NullString{String: tx.row.ID, Valid: true})
	if err != nil {
		return nil, fmt.Errorf("read child sessions: %w", err)
	}
	var stops []childStop
	for i := range children {
		child := &children[i]
		if agentrun.SessionKind(child.Kind) != agentrun.SessionDelegation {
			continue
		}
		stop, ok, err := markChildStop(tx, child)
		if err != nil {
			return nil, err
		}
		if ok {
			stops = append(stops, stop)
		}
	}
	return stops, nil
}

// markChildStop marks the child's first turn when it is still the running task turn.
func markChildStop(tx *change, child *db.Session) (childStop, bool, error) {
	if !child.ActiveTurnID.Valid {
		return childStop{}, false, nil
	}
	turn, err := tx.q.GetTurn(tx.ctx, child.ActiveTurnID.String)
	if err != nil {
		return childStop{}, false, fmt.Errorf("read child turn: %w", err)
	}
	if turn.Seq != 1 {
		return childStop{}, false, nil // the task already ended; later turns belong to the user
	}
	if !turn.InterruptRequestedAt.Valid {
		turn.InterruptRequestedAt = intValue(tx.now)
	}
	turn.InterruptCode = intValue(int64(agentrun.ErrCancelledByParent.Code()))
	if err := saveTurn(tx, &turn); err != nil {
		return childStop{}, false, err
	}
	return childStop{id: child.ID, turnID: turn.ID, handle: child.Handle.String}, true, nil
}

func (s *Sessions) stopChildren(ctx context.Context, stops []childStop) error {
	var errsOut []error
	for _, stop := range stops {
		if err := s.stopTurn(ctx, stop.id, stop.turnID, stop.handle); err != nil {
			errsOut = append(errsOut, fmt.Errorf("stop child session %s: %w", stop.id, err))
		}
	}
	return errors.Join(errsOut...)
}

// interruptReason replaces the generic interrupt reason with one recorded on the turn.
func interruptReason(turn *db.Turn) *errs.Error {
	if turn.InterruptCode.Valid && turn.InterruptCode.Int64 == int64(agentrun.ErrCancelledByParent.Code()) {
		return agentrun.ErrCancelledByParent
	}
	return nil
}

// afterTaskTurn schedules the parent entry once a delegated child's first turn ends outside recovery.
func (s *Sessions) afterTaskTurn(tx *change, turn *db.Turn) {
	if agentrun.SessionKind(tx.row.Kind) != agentrun.SessionDelegation || turn.Seq != 1 || !tx.row.ParentSessionID.Valid {
		return
	}
	parentID, childID, parent := tx.row.ParentSessionID.String, tx.row.ID, trace.Parent(tx.ctx)
	s.store.AfterCommit(tx.ctx, func() {
		s.enqueueWithParent(parent, parentID, func(ctx context.Context) error { return s.settleEntry(ctx, childID) })
	})
}

// SettleDelegations completes parent entries of children whose task turn ended without a settled entry.
func (s *Sessions) SettleDelegations(ctx context.Context) error {
	rows, err := s.queries(ctx).UnsettledDelegations(ctx)
	if err != nil {
		return fmt.Errorf("read unsettled delegations: %w", err)
	}
	var errsOut []error
	for i := range rows {
		if err := s.settleEntry(ctx, rows[i].ID); err != nil {
			errsOut = append(errsOut, err)
		}
	}
	return errors.Join(errsOut...)
}

// settleEntry writes the parent's item.completed for a finished child and notifies the parent owner.
// It is idempotent: an entry that already completed is left unchanged.
func (s *Sessions) settleEntry(ctx context.Context, childID string) error {
	child, err := s.read(ctx, childID)
	if isMissing(err) {
		return nil
	}
	if err != nil {
		return err
	}
	if !child.ParentSessionID.Valid || !child.ParentItemID.Valid {
		return nil
	}
	task, err := s.queries(ctx).FirstTurn(ctx, childID)
	if isMissing(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read child task turn: %w", err)
	}
	if task.Status == string(agentrun.TurnRunning) {
		return nil
	}
	err = s.change(ctx, child.ParentSessionID.String, true, func(tx *change) error {
		return settleParentEntry(tx, &child, &task)
	})
	if isMissing(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("settle delegation entry: %w", err)
	}
	return nil
}

func settleParentEntry(tx *change, child *db.Session, task *db.Turn) error {
	item := sql.NullString{String: child.ParentItemID.String, Valid: true}
	done, err := tx.q.EntryCompleted(tx.ctx, db.EntryCompletedParams{SessionID: tx.row.ID, ItemID: item})
	if err != nil {
		return fmt.Errorf("read delegation entry state: %w", err)
	}
	if done {
		return nil
	}
	started, err := tx.q.FirstItemEvent(tx.ctx, db.FirstItemEventParams{SessionID: tx.row.ID, ItemID: item})
	if err != nil {
		return fmt.Errorf("read delegation entry: %w", err)
	}
	var entry agentrun.Item
	if err := json.Unmarshal([]byte(started.Payload), &entry); err != nil {
		return fmt.Errorf("decode delegation entry: %w", err)
	}
	turn, err := tx.q.GetTurn(tx.ctx, started.TurnID.String)
	if err != nil {
		return fmt.Errorf("read delegation entry turn: %w", err)
	}
	entry.Status = entryStatus(agentrun.TurnStatus(task.Status))
	if task.ErrorCode.Valid {
		entry.Error = &agentrun.ItemErrorData{Code: count32(task.ErrorCode.Int64), Msg: task.ErrorMsg.String}
	}
	tx.row.RunningDelegations = max(0, tx.row.RunningDelegations-1)
	return tx.event(&turn, entry.ID, string(agentrun.EventItemCompleted), true, &entry)
}

// writeChild inserts the child session and writes the parent's in-progress entry item.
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
		ID: itemID, Kind: agentrun.ItemDelegation, Status: agentrun.ItemInProgress,
		Text: &title, SessionID: childID, Owner: &owner, Provider: input.Provider,
	}
	if err := agentrun.ValidateItem(&item); err != nil {
		return fmt.Errorf("validate delegation entry: %w", err)
	}
	tx.row.RunningDelegations++
	// Final, so a reloaded ended turn still shows the entry while the child runs.
	return tx.event(turn, itemID, string(agentrun.EventItemStarted), true, &item)
}

// entryStatus maps the child's ended task turn to its entry item status.
func entryStatus(status agentrun.TurnStatus) agentrun.ItemStatus {
	switch status {
	case agentrun.TurnCompleted:
		return agentrun.ItemCompleted
	case agentrun.TurnFailed:
		return agentrun.ItemFailed
	case agentrun.TurnInterrupted, agentrun.TurnRunning:
		return agentrun.ItemCancelled
	}
	return agentrun.ItemCancelled
}
