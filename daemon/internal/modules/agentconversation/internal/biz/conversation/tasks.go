package conversation

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
)

// Background task text bounds.
const (
	maxTaskDescription = 500
	maxTaskSummary     = 2000
)

// keepStreamed keeps the stored text or output of an item whose new snapshot omits it.
func keepStreamed(item *contract.Item, stored string) (*contract.Item, error) {
	if item.Text != nil && item.Output != "" {
		return item, nil
	}
	var previous contract.Item
	if err := json.Unmarshal([]byte(stored), &previous); err != nil {
		return nil, fmt.Errorf("decode stored item: %w", err)
	}
	merged := *item
	if merged.Text == nil && previous.Text != nil && (item.Kind == contract.ItemAssistantText || item.Kind == contract.ItemReasoning) {
		merged.Text = previous.Text
	}
	if merged.Output == "" {
		merged.Output = previous.Output
	}
	return &merged, nil
}

// recordBackgroundTask mirrors a provider background task as a session row and a
// background_task item. A task is created only when it starts and changes only while running.
func (u *unit) recordBackgroundTask(update *contract.BackgroundTask) error {
	if update == nil || update.NativeID == "" {
		return nil
	}
	row, found, err := u.repo.BackgroundTask(u.ctx, u.id(), update.NativeID)
	if err != nil {
		return fmt.Errorf("read background task: %w", err)
	}
	created := !found
	if created {
		if !update.Started {
			return nil
		}
		turnID, err := u.taskOriginTurn()
		if err != nil || turnID == "" {
			return err
		}
		itemID, err := u.e.newID()
		if err != nil {
			return err
		}
		row = TaskRow{SessionID: u.id(), TaskRef: update.NativeID, TurnID: turnID, ItemID: itemID}
	} else if row.Status != contract.ItemInProgress {
		return nil
	}
	if update.Description != "" {
		row.Description = session.Preview(update.Description, maxTaskDescription)
	}
	if update.Summary != "" {
		row.Summary = truncate(update.Summary, maxTaskSummary)
	}
	row.Status = update.Status
	return u.saveBackgroundTask(&row, created)
}

func (u *unit) taskOriginTurn() (string, error) {
	t, ok, err := u.runningTurn()
	if err != nil || ok {
		return t.ID, err
	}
	latest, ok, err := u.repo.LatestTurn(u.ctx, u.id())
	if err != nil {
		return "", fmt.Errorf("find background task origin: %w", err)
	}
	if !ok {
		return "", nil
	}
	return latest.ID, nil
}

// cancelBackgroundTasks ends every open background task of the session.
func (u *unit) cancelBackgroundTasks() error {
	rows, err := u.repo.OpenBackgroundTasks(u.ctx, u.id())
	if err != nil {
		return fmt.Errorf("read open background tasks: %w", err)
	}
	for i := range rows {
		rows[i].Status = contract.ItemCancelled
		if err := u.saveBackgroundTask(&rows[i], false); err != nil {
			return err
		}
	}
	return nil
}

func (u *unit) saveBackgroundTask(row *TaskRow, created bool) error {
	if err := u.repo.SaveBackgroundTask(u.ctx, row); err != nil {
		return fmt.Errorf("save background task: %w", err)
	}
	typ := contract.EventItemUpdated
	switch {
	case created:
		typ = contract.EventItemStarted
	case row.Status != contract.ItemInProgress:
		typ = contract.EventItemCompleted
	}
	text := strings.TrimSpace(row.Description + "\n" + row.Summary)
	t, err := u.turnByID(row.TurnID)
	if err != nil {
		return err
	}
	return u.recordItem(&t, typ, &contract.Item{
		ID: row.ItemID, Kind: contract.ItemBackgroundTask, Status: row.Status, Text: &text,
	})
}

func truncate(text string, limit int) string {
	runes := []rune(text)
	if len(runes) <= limit {
		return text
	}
	return string(runes[:limit])
}
