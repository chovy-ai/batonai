package repository

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// BackgroundTask reads one background task mirror.
func (r *Repo) BackgroundTask(ctx context.Context, sessionID, taskRef string) (conversation.TaskRow, bool, error) {
	row, err := r.q(ctx).GetBackgroundTask(ctx, db.GetBackgroundTaskParams{SessionID: sessionID, TaskRef: taskRef})
	ok, err := found("background task", err)
	if !ok {
		return conversation.TaskRow{}, false, err
	}
	return taskOf(&row), true, nil
}

// SaveBackgroundTask inserts or updates a background task mirror.
func (r *Repo) SaveBackgroundTask(ctx context.Context, t *conversation.TaskRow) error {
	if err := r.q(ctx).UpsertBackgroundTask(ctx, db.UpsertBackgroundTaskParams{
		SessionID: t.SessionID, TaskRef: t.TaskRef, TurnID: t.TurnID, ItemID: t.ItemID,
		Description: t.Description, Summary: t.Summary, Status: string(t.Status),
	}); err != nil {
		return fmt.Errorf("upsert background task: %w", err)
	}
	return nil
}

// OpenBackgroundTasks lists a session's running background tasks.
func (r *Repo) OpenBackgroundTasks(ctx context.Context, sessionID string) ([]conversation.TaskRow, error) {
	rows, err := r.q(ctx).OpenBackgroundTasks(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("select open background tasks: %w", err)
	}
	out := make([]conversation.TaskRow, 0, len(rows))
	for i := range rows {
		out = append(out, taskOf(&rows[i]))
	}
	return out, nil
}

func taskOf(row *db.SessionBackgroundTask) conversation.TaskRow {
	return conversation.TaskRow{
		SessionID: row.SessionID, TaskRef: row.TaskRef, TurnID: row.TurnID, ItemID: row.ItemID,
		Description: row.Description, Summary: row.Summary, Status: contract.ItemStatus(row.Status),
	}
}
