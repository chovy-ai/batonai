package claude

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func (c *claudeConn) onBackgroundTask(raw []byte) {
	var frame struct {
		Subtype     string `json:"subtype"`
		TaskID      string `json:"task_id"`
		Description string `json:"description"`
		Summary     string `json:"summary"`
		Status      string `json:"status"`
		Patch       struct {
			Description string `json:"description"`
			Error       string `json:"error"`
			Status      string `json:"status"`
		} `json:"patch"`
	}
	if err := json.Unmarshal(raw, &frame); err != nil || frame.TaskID == "" {
		return
	}
	update := &agentrun.BackgroundTask{
		NativeID: frame.TaskID, Description: frame.Description, Summary: frame.Summary, Status: agentrun.ItemInProgress,
	}
	switch frame.Subtype {
	case "task_started":
		update.Started = true
	case "task_progress":
	case "task_updated":
		update.Description, update.Summary = frame.Patch.Description, frame.Patch.Error
		update.Status = backgroundStatus(frame.Patch.Status)
	case "task_notification":
		update.Status = backgroundStatus(frame.Status)
		if update.Status == agentrun.ItemInProgress {
			return
		}
	default:
		return
	}
	c.emit(&agentrun.Event{Type: agentrun.EventBackgroundTask, Task: update})
}

func backgroundStatus(status string) agentrun.ItemStatus {
	switch status {
	case "completed":
		return agentrun.ItemCompleted
	case "failed":
		return agentrun.ItemFailed
	case "stopped", "killed":
		return agentrun.ItemCancelled
	default:
		return agentrun.ItemInProgress
	}
}

// StopTasks requests cancellation of all supplied native task IDs.
func (c *claudeConn) StopTasks(ctx context.Context, ids []string) error {
	var joined error
	for _, id := range ids {
		if _, err := c.control(ctx, map[string]any{"subtype": "stop_task", "task_id": id}); err != nil {
			joined = errors.Join(joined, fmt.Errorf("stop claude task: %w", err))
		}
	}
	return joined
}
