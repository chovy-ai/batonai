package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

// ScheduleTitle queues ephemeral title generation separately from interactive session work.
func (s *Sessions) ScheduleTitle(ctx context.Context, job *agentrun.TitleJob) {
	manager, ok := s.runtime.(*Manager)
	if !ok {
		return
	}
	parent := trace.Parent(ctx)
	s.jobs.Enqueue("title", func(ctx context.Context) error {
		return s.generateSessionTitle(trace.WithParent(ctx, parent), manager, job)
	})
}

func (s *Sessions) generateSessionTitle(ctx context.Context, manager *Manager, job *agentrun.TitleJob) error {
	ready, err := job.Eligible(ctx)
	if err != nil {
		return fmt.Errorf("check title job eligibility: %w", err)
	}
	if !ready {
		return nil
	}
	row, err := s.read(ctx, job.SessionID)
	if isMissing(err) {
		return nil
	}
	if err != nil || row.ActiveTurnID.Valid {
		return err
	}
	configured, err := manager.adapter(agentrun.Provider(row.Provider))
	if err != nil {
		return err
	}
	generator, installed := configured.(adapter.TitleGenerator)
	if !installed {
		return nil
	}
	first, err := s.queries(ctx).FirstUserMessage(ctx, row.ID)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && strings.TrimSpace(first) == "") {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read first user message for title: %w", err)
	}
	title, err := generator.GenerateTitle(ctx, row.Model.String, first)
	if ctx.Err() != nil {
		return fmt.Errorf("generate session title: %w", ctx.Err())
	}
	if err != nil {
		s.logger.WarnContext(ctx, "generate session title", "provider", row.Provider, "error", err)
	}
	if err := job.Complete(ctx, title); err != nil {
		return fmt.Errorf("save conversation title result: %w", err)
	}
	return nil
}
