package task

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

// Observe queues committed events by the main session, never invoking a provider inline.
func (m *Manager) Observe(ctx context.Context, id string, events []contract.Event) {
	parent := id
	task, err := m.repo.Task(ctx, id)
	if err == nil {
		parent = task.ParentID
	} else if !errors.Is(err, contract.ErrTaskNotFound) {
		m.logger.ErrorContext(ctx, "resolve delegation notification", "session_id", id, "error", err)
		return
	}
	m.jobs.Enqueue("delegation:"+parent, func(ctx context.Context) error { return m.process(ctx, parent, id, events) })
}

func (m *Manager) process(ctx context.Context, parent, id string, events []contract.Event) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		tasks, err := m.repo.Tasks(ctx)
		if err != nil {
			return fmt.Errorf("list delegated tasks: %w", err)
		}
		for i := range tasks {
			task := &tasks[i]
			if task.ParentID != parent {
				continue
			}
			if err := m.processTask(ctx, task, id, events); err != nil {
				return err
			}
		}
		return nil
	})
	return operationError("process delegation notification", err)
}

func (m *Manager) processTask(ctx context.Context, task *Record, id string, events []contract.Event) error {
	rounds, err := m.repo.Rounds(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("read assigned rounds: %w", err)
	}
	questions, err := m.repo.Questions(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("read routed questions: %w", err)
	}
	for i := range events {
		event := &events[i]
		if err := m.parentEvent(ctx, task, &rounds, questions, id, event); err != nil {
			return err
		}
		if task.ID != id {
			continue
		}
		for i := range rounds {
			if err := m.childEvent(ctx, task, &rounds[i], event); err != nil {
				return err
			}
		}
	}
	if task.ID != id {
		return nil
	}
	return m.refresh(ctx, task)
}

func (m *Manager) refresh(ctx context.Context, task *Record) error {
	if err := m.routePending(ctx, task); err != nil {
		return err
	}
	if err := m.closeQuestions(ctx, task); err != nil {
		return err
	}
	if err := m.wake(ctx, task.ParentID); err != nil {
		return err
	}
	return m.publish(ctx, task)
}

func (m *Manager) childEvent(ctx context.Context, task *Record, r *Round, event *contract.Event) error {
	switch event.Type {
	case "message.created":
		var message struct {
			SubmissionID string `json:"submission_id"`
			TurnID       string `json:"turn_id"`
		}
		if err := json.Unmarshal(event.Payload, &message); err != nil {
			return fmt.Errorf("decode assigned message: %w", err)
		}
		if r.Status != contract.Queued || !roundSubmission(r, message.SubmissionID) {
			return nil
		}
		r.TurnID = message.TurnID
		r.Status = contract.Running
	case "turn.completed":
		if r.TurnID == event.TurnID && r.Status == contract.Running {
			return m.finish(ctx, task, r, false)
		}
		return nil
	case "submission.updated":
		var sub struct {
			ID     string `json:"submission_id"`
			Status string `json:"status"`
		}
		if err := json.Unmarshal(event.Payload, &sub); err != nil {
			return fmt.Errorf("decode delegated submission: %w", err)
		}
		if r.Status != contract.Queued || sub.Status != "removed" || !roundSubmission(r, sub.ID) {
			return nil
		}
		r.Status = contract.Interrupted
	default:
		return nil
	}
	r.UpdatedAt = m.clock.Now()
	return operationError("save assigned round", m.repo.SaveRound(ctx, r))
}

func roundSubmission(r *Round, id string) bool {
	return id != "" && (id == r.SubmissionID || id == r.ContinueSubmissionID)
}

func (m *Manager) parentEvent(ctx context.Context, task *Record, rounds *[]Round, questions []Question, id string, event *contract.Event) error {
	if id != task.ParentID {
		return nil
	}
	switch event.Type {
	case "message.created":
		return m.parentMessage(ctx, *rounds, questions, event.Payload)
	case "turn.completed":
		return m.unansweredQuestions(ctx, task, questions, event.TurnID)
	default:
		return nil
	}
}

func (m *Manager) parentMessage(ctx context.Context, rounds []Round, questions []Question, payload json.RawMessage) error {
	var message struct {
		SubmissionID string `json:"submission_id"`
		TurnID       string `json:"turn_id"`
	}
	if err := json.Unmarshal(payload, &message); err != nil {
		return fmt.Errorf("decode main session message: %w", err)
	}
	for i := range rounds {
		r := &rounds[i]
		if r.WakeSubmissionID == "" || r.WakeSubmissionID != message.SubmissionID || r.ReportedAt != nil {
			continue
		}
		now := m.clock.Now()
		r.ReportedAt = &now
		if err := m.repo.SaveRound(ctx, r); err != nil {
			return fmt.Errorf("record delivered result: %w", err)
		}
	}
	for i := range questions {
		q := &questions[i]
		if q.SubmissionID == "" || q.SubmissionID != message.SubmissionID {
			continue
		}
		q.ParentTurnID = message.TurnID
		q.UpdatedAt = m.clock.Now()
		if err := m.repo.SaveQuestion(ctx, q); err != nil {
			return fmt.Errorf("bind question to parent turn: %w", err)
		}
	}
	return nil
}

func (m *Manager) unansweredQuestions(ctx context.Context, task *Record, questions []Question, turn string) error {
	for i := range questions {
		q := &questions[i]
		if q.ParentTurnID != turn || q.Route != contract.RouteParent || q.AnsweredBy != "" {
			continue
		}
		q.Route = contract.RouteUser
		q.Reason = "no_answer"
		q.UpdatedAt = m.clock.Now()
		if err := m.repo.SaveQuestion(ctx, q); err != nil {
			return fmt.Errorf("hand unanswered question to user: %w", err)
		}
		if err := m.publish(ctx, task); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) finish(ctx context.Context, task *Record, r *Round, recovering bool) error {
	content, err := m.runtime.ReadTurn(ctx, task.ID, r.TurnID)
	if err != nil {
		return fmt.Errorf("read finished assigned turn: %w", err)
	}
	if content.Turn.Status == "running" {
		return nil
	}
	if content.Turn.Reason != nil && content.Turn.Reason.Code == 202014 {
		if !recovering {
			return nil
		}
		if !r.Continued {
			return m.continueRound(ctx, task, r)
		}
	}
	r.Status = string(content.Turn.Status)
	if content.Turn.Reason != nil && content.Turn.Reason.Code == 202016 {
		r.Status = contract.Cancelled
	}
	r.UpdatedAt = m.clock.Now()
	return operationError("save assigned round", m.repo.SaveRound(ctx, r))
}

// Recover reconciles durable records once, after the listener has started.
func (m *Manager) Recover(ctx context.Context) error {
	tasks, err := m.repo.Tasks(ctx)
	if err != nil {
		return fmt.Errorf("list tasks for recovery: %w", err)
	}
	for i := range tasks {
		task := &tasks[i]
		err := m.tx.InTx(ctx, func(ctx context.Context) error { return m.recoverTask(ctx, task) })
		if err != nil {
			return fmt.Errorf("recover delegated task %s: %w", task.ID, err)
		}
	}
	return nil
}

func (m *Manager) recoverTask(ctx context.Context, task *Record) error {
	rounds, err := m.repo.Rounds(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("read recovery rounds: %w", err)
	}
	for i := range rounds {
		r := &rounds[i]
		if r.Status == contract.Queued {
			if err := m.recoverQueued(ctx, task, r); err != nil {
				return err
			}
		}
		if r.Status == contract.Running {
			if err := m.finish(ctx, task, r, true); err != nil {
				return err
			}
		}
	}
	return m.refresh(ctx, task)
}

func (m *Manager) recoverQueued(ctx context.Context, task *Record, r *Round) error {
	// A continuation, when present, supersedes the original crashed turn.
	submissionID := r.SubmissionID
	if r.ContinueSubmissionID != "" {
		submissionID = r.ContinueSubmissionID
	}
	turn, err := m.findSubmissionTurn(ctx, task.ID, submissionID)
	if err != nil {
		return err
	}
	if turn != "" {
		r.TurnID = turn
		r.Status = contract.Running
		return operationError("bind recovered assignment", m.repo.SaveRound(ctx, r))
	}
	child, err := m.runtime.Get(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("read queued child: %w", err)
	}
	queue, err := m.runtime.GetQueue(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("read child recovery queue: %w", err)
	}
	for i := range queue.Submissions {
		if queue.Submissions[i].ID == submissionID {
			return m.resume(ctx, &child)
		}
	}
	r.Status = contract.Interrupted
	r.UpdatedAt = m.clock.Now()
	return operationError("mark removed assignment", m.repo.SaveRound(ctx, r))
}

func (m *Manager) findSubmissionTurn(ctx context.Context, id string, ids ...string) (string, error) {
	var before int64
	for {
		page, err := m.runtime.ListTurns(ctx, id, before, 100)
		if err != nil {
			return "", fmt.Errorf("find assignment message: %w", err)
		}
		for i := range page.Turns {
			content := &page.Turns[i]
			if submittedInTurn(content, ids) {
				return content.Turn.ID, nil
			}
			if before == 0 || content.Turn.Index < before {
				before = content.Turn.Index
			}
		}

		if !page.HasOlderTurns || len(page.Turns) == 0 {
			return "", nil
		}
	}
}

func (m *Manager) continueRound(ctx context.Context, task *Record, r *Round) error {
	parent, err := m.runtime.Get(ctx, task.ParentID)
	if err != nil {
		return operationError("read runtime session", err)
	}
	child, err := m.runtime.Get(ctx, task.ID)
	if err != nil {
		return operationError("read runtime session", err)
	}
	if err := m.resume(ctx, &child); err != nil {
		return err
	}
	sent, err := m.context.Send(ctx, task.ID, &contract.ContextInput{Text: "上一轮被重启打断，请继续", Kind: "delegation", PermissionMode: string(parent.Settings.PermissionMode)})
	if err != nil {
		return operationError("submit session context", err)
	}
	r.ContinueSubmissionID = sent.SubmissionID
	r.Continued = true
	r.TurnID = sent.TurnID
	r.Status = contract.Queued
	if sent.TurnID != "" {
		r.Status = contract.Running
	}
	r.UpdatedAt = m.clock.Now()
	return operationError("save assigned round", m.repo.SaveRound(ctx, r))
}

func submittedInTurn(content *contract.TurnContent, ids []string) bool {
	for i := range content.Messages {
		for idIndex := range ids {
			id := ids[idIndex]
			if id != "" && content.Messages[i].SubmissionID == id {
				return true
			}
		}
	}
	return false
}
