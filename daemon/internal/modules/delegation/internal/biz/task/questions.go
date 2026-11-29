package task

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func (m *Manager) routePending(ctx context.Context, task *Record) error {
	rounds, err := m.repo.Rounds(ctx, task.ID)
	if err != nil {
		return operationError("read assigned rounds", err)
	}
	questions, err := m.repo.Questions(ctx, task.ID)
	if err != nil {
		return operationError("read routed questions", err)
	}
	known := map[string]bool{}
	for qIndex := range questions {
		q := questions[qIndex]
		known[q.InteractionID] = true
	}
	for roundIndex := range rounds {
		round := rounds[roundIndex]
		if round.Status != contract.Running || round.TurnID == "" {
			continue
		}
		content, err := m.runtime.ReadTurn(ctx, task.ID, round.TurnID)
		if err != nil {
			return operationError("read assigned turn", err)
		}
		if err := m.routeInteractions(ctx, task, content.Interactions, known); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) routeQuestion(ctx context.Context, task *Record, interaction *contract.Interaction) error {
	parent, err := m.runtime.Get(ctx, task.ParentID)
	if err != nil {
		return operationError("read runtime session", err)
	}
	owner, err := m.owners.State(ctx, &parent)
	if err != nil {
		return operationError("read session owner", err)
	}
	queue, err := m.runtime.GetQueue(ctx, parent.ID)
	if err != nil {
		return operationError("read session queue", err)
	}
	restarted, err := m.restarted(ctx, parent.ID)
	if err != nil {
		return err
	}
	var request contract.InteractionRequest
	if err := json.Unmarshal(interaction.Request, &request); err != nil {
		return fmt.Errorf("decode child question: %w", err)
	}
	secret := false
	for qIndex := range request.Questions {
		q := request.Questions[qIndex]
		secret = secret || q.Secret
	}
	now := m.clock.Now()
	q := Question{TaskID: task.ID, InteractionID: interaction.ID, Route: contract.RouteUser, CreatedAt: now, UpdatedAt: now}
	switch {
	case secret:
		q.Reason = "secret"
	case owner.Archived:
		q.Reason = "archived"
	case parent.ActiveTurnID != "":
		q.Reason = "parent_busy"
	case queue.Queue.Paused || restarted:
		q.Reason = "queue_paused"
	default:
		q.Route = contract.RouteParent
	}
	if q.Route == contract.RouteParent {
		text, err := json.Marshal(request.Questions)
		if err != nil {
			return fmt.Errorf("encode child questions: %w", err)
		}
		sent, err := m.context.Send(ctx, parent.ID, &contract.ContextInput{Kind: "delegation", Text: "子任务需要回答", Context: fmt.Sprintf("Task %s asks interaction %s:\n%s\nUse delegation_answer to answer if certain; otherwise hand over the original question to the user with a note.", task.ID, interaction.ID, text)})
		if err != nil {
			return operationError("submit session context", err)
		}
		q.SubmissionID = sent.SubmissionID
		q.ParentTurnID = sent.TurnID
	}
	return operationError("save question routing", m.repo.SaveQuestion(ctx, &q))
}

func (m *Manager) findInteraction(ctx context.Context, task *Record, id string) (contract.Session, contract.Interaction, error) {
	child, err := m.runtime.Get(ctx, task.ID)
	if err != nil {
		return child, contract.Interaction{}, operationError("read runtime session", err)
	}
	rounds, err := m.repo.Rounds(ctx, task.ID)
	if err != nil {
		return child, contract.Interaction{}, operationError("read assigned rounds", err)
	}
	for roundIndex := range rounds {
		round := rounds[roundIndex]
		if round.TurnID == "" {
			continue
		}
		content, err := m.runtime.ReadTurn(ctx, task.ID, round.TurnID)
		if err != nil {
			return child, contract.Interaction{}, operationError("read assigned turn", err)
		}
		for interactionIndex := range content.Interactions {
			interaction := content.Interactions[interactionIndex]
			if interaction.ID == id {
				return child, interaction, nil
			}
		}
	}
	return child, contract.Interaction{}, contract.ErrInteractionClosed
}

func (m *Manager) closeQuestions(ctx context.Context, task *Record) error {
	questions, err := m.repo.Questions(ctx, task.ID)
	if err != nil {
		return operationError("read routed questions", err)
	}
	for qIndex := range questions {
		q := questions[qIndex]
		_, interaction, err := m.findInteraction(ctx, task, q.InteractionID)
		if err != nil && !errors.Is(err, contract.ErrInteractionClosed) {
			return err
		}
		if err == nil && interaction.Status == "pending" {
			continue
		}
		if q.SubmissionID != "" {
			if _, err = m.context.Withdraw(ctx, task.ParentID, q.SubmissionID); err != nil {
				return operationError("withdraw queued system message", err)
			}
		}
		if interaction.Status == "answered" && q.AnsweredBy == "" {
			q.AnsweredBy = contract.RouteUser
			q.UpdatedAt = m.clock.Now()
			if err := m.repo.SaveQuestion(ctx, &q); err != nil {
				return operationError("save question routing", err)
			}
		}
	}
	return nil
}

// Answer handles only child questions. Model callers never receive an approval operation.
func (m *Manager) Answer(ctx context.Context, caller contract.Caller, in contract.AnswerInput) (bool, error) {
	applied := false
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		var err error
		applied, err = m.answer(ctx, caller, in)
		return err
	})
	return applied, operationError("commit delegation transaction", err)
}

// AnswerQuestion applies the user's answer to the original child interaction.
func (m *Manager) AnswerQuestion(ctx context.Context, id, interactionID, answer string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		task, err := m.repo.Task(ctx, id)
		if err != nil {
			return operationError("read delegated task", err)
		}
		child, interaction, err := m.findInteraction(ctx, &task, interactionID)
		if err != nil {
			return err
		}
		if interaction.Status != "pending" {
			return contract.ErrInteractionClosed
		}
		if interaction.Kind != "question" {
			return errs.ErrInvalidArgument
		}
		if err := m.owners.Answer(ctx, &child, interactionID, "answered", answer); err != nil {
			return operationError("answer child interaction", err)
		}
		if err := m.closeQuestions(ctx, &task); err != nil {
			return err
		}
		return m.publish(ctx, &task)
	})
	return operationError("answer original child question", err)
}

func (m *Manager) routeInteractions(ctx context.Context, task *Record, interactions []contract.Interaction, known map[string]bool) error {
	for i := range interactions {
		interaction := &interactions[i]
		if interaction.Status != "pending" {
			continue
		}
		if interaction.Kind == "approval" {
			if err := m.applyGrant(ctx, task, interaction); err != nil {
				return err
			}
			continue
		}
		if known[interaction.ID] {
			continue
		}
		if err := m.routeQuestion(ctx, task, interaction); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) answer(ctx context.Context, caller contract.Caller, in contract.AnswerInput) (bool, error) {
	parent, err := m.caller(ctx, caller, false)
	if err != nil {
		return false, err
	}
	task, err := m.owned(ctx, parent.ID, in.TaskID)
	if err != nil {
		return false, err
	}
	child, interaction, err := m.findInteraction(ctx, &task, in.InteractionID)
	if errors.Is(err, contract.ErrInteractionClosed) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if interaction.Status != "pending" {
		return false, nil
	}
	if interaction.Kind != "question" {
		return false, errs.ErrInvalidArgument
	}
	question, err := m.parentQuestion(ctx, &task, &interaction)
	if err != nil {
		return false, err
	}
	if in.Handover {
		question.Route = contract.RouteUser
		question.Reason = "handed_over"
		question.Note = in.Note
	} else {
		if err := m.owners.Answer(ctx, &child, in.InteractionID, "answered", in.Answers); err != nil {
			return false, operationError("answer child interaction", err)
		}
		question.AnsweredBy = contract.RouteParent
	}
	question.UpdatedAt = m.clock.Now()
	if err := m.repo.SaveQuestion(ctx, question); err != nil {
		return false, operationError("save question routing", err)
	}

	if !in.Handover {
		if err := m.closeQuestions(ctx, &task); err != nil {
			return false, err
		}
	}
	return true, m.publish(ctx, &task)
}

func (m *Manager) parentQuestion(ctx context.Context, task *Record, interaction *contract.Interaction) (*Question, error) {
	var request contract.InteractionRequest
	if err := json.Unmarshal(interaction.Request, &request); err != nil {
		return nil, fmt.Errorf("decode delegated question: %w", err)
	}
	for qIndex := range request.Questions {
		q := request.Questions[qIndex]
		if q.Secret {
			return nil, errs.ErrInvalidArgument
		}
	}
	questions, err := m.repo.Questions(ctx, task.ID)
	if err != nil {
		return nil, operationError("read routed questions", err)
	}
	var question *Question
	for i := range questions {
		if questions[i].InteractionID == interaction.ID {
			question = &questions[i]
			break
		}
	}
	if question == nil {
		return nil, contract.ErrInteractionClosed
	}
	return question, nil
}
