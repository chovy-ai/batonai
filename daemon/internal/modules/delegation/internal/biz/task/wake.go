package task

import (
	"context"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

type report struct {
	task  Record
	round Round
}

func (m *Manager) wake(ctx context.Context, parentID string) error {
	parent, err := m.runtime.Get(ctx, parentID)
	if err != nil {
		return fmt.Errorf("read wake recipient: %w", err)
	}
	owner, err := m.owners.State(ctx, &parent)
	if err != nil {
		return fmt.Errorf("read wake recipient state: %w", err)
	}
	if owner.Archived {
		return nil
	}
	queue, err := m.runtime.GetQueue(ctx, parentID)
	if err != nil {
		return fmt.Errorf("read wake queue: %w", err)
	}
	waiting := map[string]bool{}
	for i := range queue.Submissions {
		waiting[queue.Submissions[i].ID] = true
	}
	tasks, err := m.repo.Tasks(ctx)
	if err != nil {
		return fmt.Errorf("list tasks for wake: %w", err)
	}
	reports, wakeID, err := m.reports(ctx, parentID, tasks, waiting)
	if err != nil {
		return err
	}
	if len(reports) == 0 {
		return nil
	}
	var text strings.Builder
	for i := range reports {
		if err := m.writeReport(ctx, &text, &reports[i]); err != nil {
			return err
		}
	}
	if err := m.writeOutstanding(ctx, &text, parentID, tasks); err != nil {
		return err
	}
	input := &contract.ContextInput{Text: fmt.Sprintf("子任务「%s」已结束", reports[len(reports)-1].task.Title), Kind: "delegation", Context: text.String()}
	wakeID, immediate, err := m.deliverWake(ctx, parentID, wakeID, input)
	if err != nil {
		return err
	}
	for i := range reports {
		r := &reports[i].round
		r.WakeSubmissionID = wakeID
		if immediate {
			now := m.clock.Now()
			r.ReportedAt = &now
		}
		if err := m.repo.SaveRound(ctx, r); err != nil {
			return fmt.Errorf("record pending result wake: %w", err)
		}
	}
	return nil
}

func (m *Manager) reports(ctx context.Context, parent string, tasks []Record, waiting map[string]bool) ([]report, string, error) {
	var reports []report
	var wakeID string
	for i := range tasks {
		task := &tasks[i]
		if task.ParentID != parent {
			continue
		}
		rounds, err := m.repo.Rounds(ctx, task.ID)
		if err != nil {
			return nil, "", fmt.Errorf("read task report rounds: %w", err)
		}
		for i := range rounds {
			r := &rounds[i]
			pending, err := m.unreported(ctx, parent, r, waiting)
			if err != nil {
				return nil, "", err
			}
			if !pending {
				continue
			}
			if waiting[r.WakeSubmissionID] {
				wakeID = r.WakeSubmissionID
			}
			reports = append(reports, report{*task, *r})
		}
	}
	return reports, wakeID, nil
}

func (m *Manager) unreported(ctx context.Context, parent string, r *Round, waiting map[string]bool) (bool, error) {
	if active(r.Status) || r.Status == contract.Cancelled || r.ReportedAt != nil {
		return false, nil
	}
	if r.WakeSubmissionID == "" || waiting[r.WakeSubmissionID] {
		return true, nil
	}
	turn, err := m.findSubmissionTurn(ctx, parent, r.WakeSubmissionID)
	if err != nil {
		return false, err
	}
	if turn == "" {
		return true, nil
	}
	now := m.clock.Now()
	r.ReportedAt = &now
	return false, operationError("recover delivered result report", m.repo.SaveRound(ctx, r))
}

func (m *Manager) writeReport(ctx context.Context, text *strings.Builder, r *report) error {
	fmt.Fprintf(text, "Task %s (%q, %s:%s), assignment %d: %s\n", r.task.ID, r.task.Title, r.task.TargetKind, r.task.TargetID, r.round.Number, r.round.Status)
	if r.round.TurnID == "" {
		return nil
	}
	result, err := m.context.ReadResult(ctx, r.task.ID, r.round.TurnID)
	if err != nil {
		return fmt.Errorf("read result for parent wake: %w", err)
	}
	if result.Error != nil {
		fmt.Fprintf(text, "Reason: %s (%d)\n", result.Error.Msg, result.Error.Code)
	}
	text.WriteString(limited(result.Text, 8*1024))
	text.WriteByte('\n')
	if len(result.Text) > 8*1024 {
		text.WriteString("Result truncated; use delegation_read with this task ID for the full conclusion.\n")
	}
	content, err := m.runtime.ReadTurn(ctx, r.task.ID, r.round.TurnID)
	if err != nil {
		return fmt.Errorf("read user supplements: %w", err)
	}
	for i := range content.Messages {
		message := &content.Messages[i]
		if message.Steered {
			fmt.Fprintf(text, "User supplement (verbatim):\n%s\n", message.Text)
		}
	}
	return nil
}

func (m *Manager) writeOutstanding(ctx context.Context, text *strings.Builder, parent string, tasks []Record) error {
	outstanding := false
	for i := range tasks {
		task := &tasks[i]
		if task.ParentID != parent {
			continue
		}
		state, err := m.state(ctx, task)
		if err != nil {
			return err
		}
		if !active(state.Status) {
			continue
		}
		outstanding = true
		fmt.Fprintf(text, "Other task %s (%q): %s\n", task.ID, task.Title, state.Status)
	}
	if !outstanding {
		text.WriteString("All sub-tasks have ended. Perform the overall verification, then report what was done, your decisions, and decisions needed from the user.\n")
	}
	return nil
}

func (m *Manager) deliverWake(ctx context.Context, parent, wakeID string, input *contract.ContextInput) (string, bool, error) {
	if wakeID != "" {
		amended, err := m.context.Amend(ctx, parent, wakeID, input)
		if err != nil {
			return "", false, fmt.Errorf("merge pending result wake: %w", err)
		}
		if amended {
			return wakeID, false, nil
		}
	}
	restarted, err := m.restarted(ctx, parent)
	if err != nil {
		return "", false, err
	}
	if restarted {
		input.HoldReason = contract.ErrDaemonRestarted
	}
	sent, err := m.context.Send(ctx, parent, input)
	if err != nil {
		return "", false, fmt.Errorf("wake main session: %w", err)
	}
	return sent.SubmissionID, sent.TurnID != "", nil
}

func (m *Manager) restarted(ctx context.Context, id string) (bool, error) {
	page, err := m.runtime.ListTurns(ctx, id, 0, 1)
	if err != nil {
		return false, operationError("read session turns", err)
	}
	if len(page.Turns) == 0 {
		return false, nil
	}
	turn := page.Turns[0].Turn
	return turn.Status == "interrupted" && turn.Reason != nil && turn.Reason.Code == 202014, nil
}

func limited(text string, n int) string {
	if len(text) <= n {
		return text
	}
	for n > 0 && !utf8.RuneStart(text[n]) {
		n--
	}
	return text[:n]
}

// Cancel changes only the latest assignment; independently submitted user turns are untouched.
func (m *Manager) Cancel(ctx context.Context, caller contract.Caller, id string) (contract.TaskState, error) {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		parent, err := m.caller(ctx, caller, false)
		if err != nil {
			return err
		}
		return m.cancelAssigned(ctx, parent.ID, id)
	})
	if err != nil {
		return contract.TaskState{}, operationError("commit delegation transaction", err)
	}
	return m.stateByID(ctx, id)
}

// BeforeDelete removes children through their owners before the runtime's FK cascade can run.
func (m *Manager) BeforeDelete(ctx context.Context, id string) error {
	tasks, err := m.repo.Tasks(ctx)
	if err != nil {
		return operationError("list delegated tasks", err)
	}
	for taskIndex := range tasks {
		task := tasks[taskIndex]
		if task.ParentID != id {
			continue
		}
		child, err := m.runtime.Get(ctx, task.ID)
		if err != nil {
			return operationError("read runtime session", err)
		}
		if err := m.owners.Delete(ctx, &child); err != nil {
			return fmt.Errorf("delete delegated owner: %w", err)
		}
		if err := m.repo.DeleteTask(ctx, task.ID); err != nil {
			return operationError("delete delegated task", err)
		}
	}
	if err := m.repo.DeleteGrants(ctx, id); err != nil {
		return operationError("delete parent grants", err)
	}
	return operationError("delete delegated task", m.repo.DeleteTask(ctx, id))
}

func (m *Manager) cancelAssigned(ctx context.Context, parent, id string) error {
	task, err := m.owned(ctx, parent, id)
	if err != nil {
		return err
	}
	rounds, err := m.repo.Rounds(ctx, id)
	if err != nil {
		return operationError("read assigned rounds", err)
	}
	if len(rounds) == 0 {
		return nil
	}
	r := rounds[len(rounds)-1]
	if r.Status != contract.Queued && r.Status != contract.Running {
		return nil
	}
	child, err := m.runtime.Get(ctx, id)
	if err != nil {
		return operationError("read runtime session", err)
	}
	if err := m.cancelRound(ctx, &child, &r); err != nil {
		return err
	}
	r.Status = contract.Cancelled
	r.UpdatedAt = m.clock.Now()
	if err := m.repo.SaveRound(ctx, &r); err != nil {
		return operationError("save assigned round", err)
	}
	return m.publish(ctx, &task)
}

func (m *Manager) cancelRound(ctx context.Context, child *contract.Session, r *Round) error {
	if r.Status == contract.Running {
		return operationError("cancel child turn", m.owners.Cancel(ctx, child, r.TurnID))
	}
	if r.ContinueSubmissionID != "" {
		_, err := m.context.Withdraw(ctx, child.ID, r.ContinueSubmissionID)
		return operationError("withdraw queued continuation", err)
	}
	q, err := m.runtime.GetQueue(ctx, child.ID)
	if err != nil {
		return operationError("read child queue", err)
	}
	return operationError("remove queued assigned message", m.owners.UpdateQueue(ctx, child, &contract.QueueAction{Type: "remove", SubmissionID: r.SubmissionID, Revision: q.Queue.Revision}))
}
