package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

type taskController interface {
	stopBackgroundTasks(context.Context, string, []string) error
}

func (s *session) observeBackgroundTask(task *agentrun.BackgroundTask) {
	if task == nil {
		return
	}
	if task.Status != agentrun.ItemInProgress {
		delete(s.tasks, task.NativeID)
		return
	}
	if task.Started {
		if s.tasks == nil {
			s.tasks = make(map[string]bool)
		}
		s.tasks[task.NativeID] = true
	}
}

// StopBackgroundTasks asks the resident provider to stop the tasks currently recorded as active,
// and stops delegated children whose task turn is still running.
func (s *Sessions) StopBackgroundTasks(ctx context.Context, id string) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("stop background tasks: %w", store.ErrInWriteTx)
	}
	var children []childStop
	err := s.change(ctx, id, false, func(tx *change) error {
		var err error
		children, err = s.markChildren(tx)
		return err
	})
	if err != nil {
		return err
	}
	return errors.Join(s.stopChildren(ctx, children), s.stopProviderTasks(ctx, id))
}

func (s *Sessions) stopProviderTasks(ctx context.Context, id string) error {
	row, err := s.read(ctx, id)
	if err != nil {
		return err
	}
	tasks, err := s.queries(ctx).ActiveBackgroundTasks(ctx, id)
	if err != nil {
		return fmt.Errorf("read running background tasks: %w", err)
	}
	if len(tasks) == 0 {
		return nil
	}
	controller, supported := s.runtime.(taskController)
	if !supported {
		return agentrun.ErrUnavailable
	}
	ids := make([]string, 0, len(tasks))
	for i := range tasks {
		ids = append(ids, tasks[i].NativeID)
	}
	if err := controller.stopBackgroundTasks(ctx, row.Handle.String, ids); err != nil {
		if noRunning(err) {
			return s.change(ctx, id, true, func(tx *change) error {
				if tx.row.Handle != row.Handle {
					return nil
				}
				return s.cancelBackgroundTasks(tx)
			})
		}
		return fmt.Errorf("stop running background tasks: %w", err)
	}
	return nil
}

func (m *Manager) stopBackgroundTasks(ctx context.Context, id string, taskIDs []string) error {
	s, err := m.session(id)
	if err != nil {
		return err
	}
	m.mu.Lock()
	conn := s.conn
	m.mu.Unlock()
	if conn == nil {
		return agentrun.ErrUnknownSession
	}
	stopper, ok := conn.(adapter.BackgroundTasks)
	if !ok {
		return agentrun.ErrUnavailable
	}
	if err := stopper.StopTasks(ctx, taskIDs); err != nil {
		return fmt.Errorf("deliver background stop request: %w", err)
	}
	return nil
}

func (s *Sessions) recordBackgroundTask(tx *change, update *agentrun.BackgroundTask) error {
	if update == nil || update.NativeID == "" {
		return nil
	}
	row, err := tx.q.BackgroundTask(tx.ctx, db.BackgroundTaskParams{
		SessionID: tx.row.ID, NativeID: update.NativeID,
	})
	created := errors.Is(err, sql.ErrNoRows)
	if err != nil && !created {
		return fmt.Errorf("read background task state: %w", err)
	}
	if created {
		if !update.Started {
			return nil
		}
		turnID, err := taskOriginTurn(tx)
		if err != nil || turnID == "" {
			return err
		}
		id, err := s.id()
		if err != nil {
			return err
		}
		row = db.AgentBackgroundTask{
			SessionID: tx.row.ID, NativeID: update.NativeID, TurnID: turnID, ItemID: id,
		}
		tx.row.BackgroundTasks++
	} else if row.Status != string(agentrun.ItemInProgress) {
		return nil
	}
	if update.Description != "" {
		row.Description = adapter.Truncate(update.Description, 500)
	}
	if update.Summary != "" {
		row.Summary = adapter.Truncate(update.Summary, 2000)
	}
	row.Status = string(update.Status)
	if row.Status != string(agentrun.ItemInProgress) {
		tx.row.BackgroundTasks = max(0, tx.row.BackgroundTasks-1)
	}
	return s.saveBackgroundTask(tx, &row, created)
}

func taskOriginTurn(tx *change) (string, error) {
	if tx.row.ActiveTurnID.Valid {
		return tx.row.ActiveTurnID.String, nil
	}
	turns, err := tx.q.ListTurns(tx.ctx, db.ListTurnsParams{
		SessionID: tx.row.ID, BeforeIndex: math.MaxInt64, PageSize: 1,
	})
	if err != nil {
		return "", fmt.Errorf("find background task origin: %w", err)
	}
	if len(turns) == 0 {
		return "", nil
	}
	return turns[0].ID, nil
}

func (s *Sessions) cancelBackgroundTasks(tx *change) error {
	rows, err := tx.q.ActiveBackgroundTasks(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("read background tasks to cancel: %w", err)
	}
	for i := range rows {
		row := &rows[i]
		row.Status = string(agentrun.ItemCancelled)
		if err := s.saveBackgroundTask(tx, row, false); err != nil {
			return err
		}
	}
	tx.row.BackgroundTasks = 0
	return nil
}

func (s *Sessions) saveBackgroundTask(tx *change, row *db.AgentBackgroundTask, created bool) error {
	if err := tx.q.WriteBackgroundTask(tx.ctx, db.WriteBackgroundTaskParams(*row)); err != nil {
		return fmt.Errorf("save background task: %w", err)
	}
	turn, err := tx.q.GetTurn(tx.ctx, row.TurnID)
	if err != nil {
		return fmt.Errorf("read origin turn for background task: %w", err)
	}
	typ := agentrun.EventItemUpdated
	switch {
	case created:
		typ = agentrun.EventItemStarted
	case row.Status != string(agentrun.ItemInProgress):
		typ = agentrun.EventItemCompleted
	}
	text := strings.TrimSpace(row.Description + "\n" + row.Summary)
	return s.recordItem(tx, &turn, typ, &agentrun.Item{
		ID: row.ItemID, Kind: agentrun.ItemBackgroundTask, Status: agentrun.ItemStatus(row.Status), Text: &text,
	})
}
