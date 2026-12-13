package agentrunimpl

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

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

// StopBackgroundTasks implements agentrun.Service.
func (m *Manager) StopBackgroundTasks(ctx context.Context, id string, taskIDs []string) error {
	s, err := m.session(id)
	if err != nil {
		return fmt.Errorf("stop background tasks: %w", err)
	}
	m.mu.Lock()
	conn := s.conn
	m.mu.Unlock()
	if conn == nil {
		return agentrun.ErrUnknownSession
	}
	stopper, ok := conn.(adapterkit.BackgroundTasks)
	if !ok {
		return agentrun.ErrUnavailable
	}
	if err := stopper.StopTasks(ctx, taskIDs); err != nil {
		return fmt.Errorf("deliver background stop request: %w", err)
	}
	return nil
}
