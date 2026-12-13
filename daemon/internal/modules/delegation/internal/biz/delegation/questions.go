package delegation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/question"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
	"github.com/chovy-ai/batonai/shared/errs"
)

type interactionQuestionPayload struct {
	Questions []struct {
		ID     string `json:"id"`
		Secret bool   `json:"secret"`
	} `json:"questions"`
	RawQuestions json.RawMessage `json:"-"`
}

func decodeQuestionPayload(raw json.RawMessage) (secret bool, questionsJSON string, err error) {
	var body struct {
		Questions json.RawMessage `json:"questions"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		return false, "", fmt.Errorf("decode child question payload: %w", err)
	}
	var parsed interactionQuestionPayload
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return false, "", fmt.Errorf("decode child question items: %w", err)
	}
	for _, q := range parsed.Questions {
		if q.Secret {
			secret = true
			break
		}
	}
	return secret, string(body.Questions), nil
}

// Answer handles model delegation_answer calls (answer or handover) checked by holder_session_id == caller (DT T5).
func (m *Manager) Answer(ctx context.Context, caller contract.Caller, in contract.AnswerInput) (bool, error) {
	applied := false
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		holder, q, questionsJSON, active, err := m.loadHeldQuestion(ctx, caller, in.TaskID, in.InteractionID)
		if err != nil || !active {
			return err
		}
		if in.Handover {
			applied, err = m.handoverQuestion(ctx, &holder, &q, questionsJSON, in.Note)
			return err
		}
		applied, err = m.answerHeldQuestion(ctx, &holder, &q, in.Answers)
		return err
	})
	if err != nil {
		return false, fmt.Errorf("answer delegation question: %w", err)
	}
	return applied, nil
}

func (m *Manager) loadHeldQuestion(ctx context.Context, caller contract.Caller, taskID, interactionID string) (SessionInfo, question.Record, string, bool, error) {
	holder, err := m.authenticateCaller(ctx, caller, true)
	if err != nil {
		return SessionInfo{}, question.Record{}, "", false, err
	}
	q, ok, err := m.repo.GetQuestion(ctx, taskID, interactionID)
	if err != nil {
		return SessionInfo{}, question.Record{}, "", false, fmt.Errorf("read routed question: %w", err)
	}
	if !ok {
		return SessionInfo{}, question.Record{}, "", false, contract.ErrTaskNotFound
	}
	if q.AnsweredBy != "" || q.Route != contract.RouteParent {
		return SessionInfo{}, question.Record{}, "", false, nil
	}
	if q.HolderSessionID != holder.ID {
		return SessionInfo{}, question.Record{}, "", false, contract.ErrTaskNotFound
	}
	interaction, err := m.findPendingInteraction(ctx, taskID, interactionID)
	if errors.Is(err, contract.ErrInteractionClosed) {
		return SessionInfo{}, question.Record{}, "", false, nil
	}
	if err != nil {
		return SessionInfo{}, question.Record{}, "", false, err
	}
	if interaction.Kind != "question" {
		return SessionInfo{}, question.Record{}, "", false, errs.ErrInvalidArgument
	}
	secret, questionsJSON, err := decodeQuestionPayload(interaction.Request)
	if err != nil {
		return SessionInfo{}, question.Record{}, "", false, err
	}
	if secret {
		return SessionInfo{}, question.Record{}, "", false, errs.ErrInvalidArgument
	}
	return holder, q, questionsJSON, true, nil
}

// AnswerQuestion applies a user's answer directly to the child session's original question interaction.
func (m *Manager) AnswerQuestion(ctx context.Context, taskID, interactionID, answers string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		child, ok, err := m.sessions.Get(ctx, taskID)
		if err != nil {
			return fmt.Errorf("read child for question answer: %w", err)
		}
		if !ok || child.ParentSessionID == "" {
			return contract.ErrTaskNotFound
		}
		interaction, err := m.findPendingInteraction(ctx, taskID, interactionID)
		if err != nil {
			return err
		}
		if interaction.Kind != "question" {
			return errs.ErrInvalidArgument
		}
		if err := m.sessions.AnswerInteraction(ctx, taskID, interactionID, "answered", answers); err != nil {
			return fmt.Errorf("answer child question: %w", err)
		}
		if err := m.closeQuestions(ctx, taskID); err != nil {
			return err
		}
		return m.publishChild(ctx, taskID)
	})
	if err != nil {
		return fmt.Errorf("answer user delegation question: %w", err)
	}
	return nil
}

func (m *Manager) answerHeldQuestion(ctx context.Context, holder *SessionInfo, q *question.Record, answers string) (bool, error) {
	if err := m.sessions.AnswerInteraction(ctx, q.ChildSessionID, q.InteractionID, "answered", answers); err != nil {
		return false, fmt.Errorf("answer child interaction: %w", err)
	}
	updated := *q
	updated.AnsweredBy = contract.RouteParent
	ok, err := m.repo.UpdateQuestionCompare(ctx, &updated, q.Route, q.HolderSessionID)
	if err != nil {
		return false, fmt.Errorf("record parent question answer: %w", err)
	}
	if !ok {
		m.logger.WarnContext(ctx, "question state changed concurrently during answer", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID, "holder", holder.ID)
		return false, nil
	}
	if q.SubmissionID != "" {
		if _, err := m.sessions.Withdraw(ctx, holder.ID, q.SubmissionID); err != nil {
			return false, fmt.Errorf("withdraw answered question submission: %w", err)
		}
	}
	return true, m.publishChild(ctx, q.ChildSessionID)
}

func (m *Manager) handoverQuestion(ctx context.Context, holder *SessionInfo, q *question.Record, questionsJSON, note string) (bool, error) {
	nextNote := question.AppendNote(q.Note, note)
	var parentState SessionState
	if holder.Depth == tree.DepthChild && holder.ParentSessionID != "" {
		st, ok, err := m.sessions.State(ctx, holder.ParentSessionID)
		if err != nil {
			return false, fmt.Errorf("read holder parent state: %w", err)
		}
		if ok {
			parentState = st
		} else {
			parentState.RootArchived = true
		}
	}
	escalate, reason := question.HandoverNext(holder.Depth, parentState.ParentQuestionState())
	updated := *q
	updated.Note = nextNote
	if escalate {
		targetID := holder.ParentSessionID
		prompt := question.FormatQuestionContext(q.ChildSessionID, q.InteractionID, questionsJSON, nextNote, tree.DepthMain)
		sent, err := m.sessions.Send(ctx, targetID, &SendSpec{
			Kind:    "delegation",
			Text:    "子任务需要回答",
			Context: prompt,
		})
		if err != nil {
			return false, fmt.Errorf("escalate question to root parent: %w", err)
		}
		updated.Route = contract.RouteParent
		updated.HolderSessionID = targetID
		updated.SubmissionID = sent.SubmissionID
		updated.ParentTurnID = sent.TurnID
		m.logger.InfoContext(ctx, "escalated child question to parent", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID, "from", holder.ID, "to", targetID)
	} else {
		updated.Route = contract.RouteUser
		updated.HolderSessionID = ""
		updated.SubmissionID = ""
		updated.ParentTurnID = ""
		m.logger.InfoContext(ctx, "handed over child question to user", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID, "holder", holder.ID, "reason", reason)
	}
	ok, err := m.repo.UpdateQuestionCompare(ctx, &updated, q.Route, q.HolderSessionID)
	if err != nil {
		return false, fmt.Errorf("update handed-over question: %w", err)
	}
	if !ok {
		m.logger.WarnContext(ctx, "question state changed concurrently during handover", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID)
		return false, nil
	}
	return true, m.publishChild(ctx, q.ChildSessionID)
}

func (m *Manager) routePendingInteractions(ctx context.Context, child *SessionInfo) (bool, error) {
	pending, err := m.sessions.ListInteractions(ctx, child.ID, true)
	if err != nil {
		return false, fmt.Errorf("list pending child interactions: %w", err)
	}
	if len(pending) == 0 {
		return false, nil
	}
	existing, err := m.repo.ListQuestionsByChild(ctx, child.ID)
	if err != nil {
		return false, fmt.Errorf("read routed questions: %w", err)
	}
	known := make(map[string]bool, len(existing))
	for i := range existing {
		known[existing[i].InteractionID] = true
	}
	changed := false
	for i := range pending {
		interaction := &pending[i]
		if interaction.Kind == "approval" {
			if err := m.applyGrant(ctx, child, interaction); err != nil {
				return false, err
			}
			changed = true
			continue
		}
		if known[interaction.ID] {
			continue
		}
		if err := m.routeNewQuestion(ctx, child, interaction); err != nil {
			return false, err
		}
		changed = true
	}
	return changed, nil
}

func (m *Manager) routeNewQuestion(ctx context.Context, child *SessionInfo, interaction *contract.Interaction) error {
	secret, questionsJSON, err := decodeQuestionPayload(interaction.Request)
	if err != nil {
		return err
	}
	parentState, ok, err := m.sessions.State(ctx, child.ParentSessionID)
	if err != nil {
		return fmt.Errorf("read parent state for question routing: %w", err)
	}
	if !ok {
		parentState.RootArchived = true
	}
	route, reason := question.InitialRoute(secret, parentState.ParentQuestionState())
	rec := question.Record{
		ChildSessionID: child.ID,
		InteractionID:  interaction.ID,
		Route:          route,
	}
	if route == contract.RouteParent {
		prompt := question.FormatQuestionContext(child.ID, interaction.ID, questionsJSON, "", parentState.Depth)
		sent, err := m.sessions.Send(ctx, child.ParentSessionID, &SendSpec{
			Kind:    "delegation",
			Text:    "子任务需要回答",
			Context: prompt,
		})
		if err != nil {
			return fmt.Errorf("send child question to parent: %w", err)
		}
		rec.HolderSessionID = child.ParentSessionID
		rec.SubmissionID = sent.SubmissionID
		rec.ParentTurnID = sent.TurnID
	} else {
		m.logger.InfoContext(ctx, "routed child question directly to user", "child_id", child.ID, "interaction_id", interaction.ID, "reason", reason)
	}
	if err := m.repo.InsertQuestion(ctx, &rec); err != nil {
		return fmt.Errorf("insert question routing: %w", err)
	}
	return nil
}

func (m *Manager) closeQuestions(ctx context.Context, childID string) error {
	questions, err := m.repo.ListQuestionsByChild(ctx, childID)
	if err != nil {
		return fmt.Errorf("list questions to close: %w", err)
	}
	if len(questions) == 0 {
		return nil
	}
	all, err := m.sessions.ListInteractions(ctx, childID, false)
	if err != nil {
		return fmt.Errorf("list child interactions for close: %w", err)
	}
	byID := make(map[string]contract.Interaction, len(all))
	for i := range all {
		byID[all[i].ID] = all[i]
	}
	for i := range questions {
		if err := m.closeQuestion(ctx, &questions[i], byID); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) closeQuestion(ctx context.Context, q *question.Record, byID map[string]contract.Interaction) error {
	if q.AnsweredBy != "" {
		return nil
	}
	interaction, exists := byID[q.InteractionID]
	if exists && interaction.Status == "pending" {
		return nil
	}
	if q.SubmissionID != "" && q.HolderSessionID != "" {
		if _, err := m.sessions.Withdraw(ctx, q.HolderSessionID, q.SubmissionID); err != nil {
			return fmt.Errorf("withdraw closed question submission: %w", err)
		}
	}
	if !exists || interaction.Status != "answered" {
		return nil
	}
	updated := *q
	updated.AnsweredBy = contract.RouteUser
	if _, err := m.repo.UpdateQuestionCompare(ctx, &updated, q.Route, q.HolderSessionID); err != nil {
		return fmt.Errorf("mark question answered by user: %w", err)
	}
	return nil
}

func (m *Manager) fallbackUnansweredQuestions(ctx context.Context, holderID, turnID string) error {
	open, err := m.repo.ListOpenQuestionsByHolder(ctx, holderID)
	if err != nil {
		return fmt.Errorf("list open questions for holder: %w", err)
	}
	for i := range open {
		q := &open[i]
		if q.ParentTurnID != turnID {
			continue
		}
		updated := *q
		updated.Route = contract.RouteUser
		updated.HolderSessionID = ""
		updated.SubmissionID = ""
		updated.ParentTurnID = ""
		ok, err := m.repo.UpdateQuestionCompare(ctx, &updated, q.Route, q.HolderSessionID)
		if err != nil {
			return fmt.Errorf("fallback unanswered question: %w", err)
		}
		if !ok {
			m.logger.WarnContext(ctx, "question changed concurrently during no_answer fallback", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID)
			continue
		}
		m.logger.InfoContext(ctx, "handed unanswered question to user", "child_id", q.ChildSessionID, "interaction_id", q.InteractionID, "holder", holderID, "reason", "no_answer")
		if err := m.publishChild(ctx, q.ChildSessionID); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) findPendingInteraction(ctx context.Context, childID, interactionID string) (contract.Interaction, error) {
	pending, err := m.sessions.ListInteractions(ctx, childID, true)
	if err != nil {
		return contract.Interaction{}, fmt.Errorf("list pending child interactions: %w", err)
	}
	for i := range pending {
		if pending[i].ID == interactionID {
			return pending[i], nil
		}
	}
	return contract.Interaction{}, contract.ErrInteractionClosed
}
