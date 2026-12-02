package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

func (tx *change) requestInteraction(turn *db.Turn, request *agentrun.Interaction) error {
	if request == nil || request.ID == "" {
		return errors.New("missing agent interaction")
	}
	payload, err := requestPayload(request)
	if err != nil {
		return err
	}
	row := db.Interaction{
		ID: request.ID, SessionID: tx.row.ID, TurnID: turn.ID, ItemID: stringValue(request.ItemID),
		Kind: string(request.Kind), Payload: payload, Status: string(agentrun.InteractionPending), CreatedAt: tx.now,
	}
	if err := tx.q.InsertInteraction(tx.ctx, db.InsertInteractionParams{
		ID: row.ID, SessionID: row.SessionID, TurnID: row.TurnID, ItemID: row.ItemID, Kind: row.Kind,
		Payload: payload, CreatedAt: row.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert agent interaction: %w", err)
	}
	tx.row.PendingInteractions++
	resource := interactionResource(&row)
	return tx.event(turn, "", string(agentrun.EventInteractionRequested), true, &resource)
}

func requestPayload(request *agentrun.Interaction) (string, error) {
	if request.Kind == agentrun.InteractionApproval && request.Approval != nil {
		approval := *request.Approval
		if approval.Paths == nil {
			approval.Paths = []string{}
		}
		return encode(approval)
	}
	if request.Kind != agentrun.InteractionQuestion {
		return "", errors.New("missing approval request")
	}
	questions := append([]agentrun.Question{}, request.Questions...)
	for i := range questions {
		if questions[i].Options == nil {
			questions[i].Options = []agentrun.Option{}
		}
	}
	return encode(struct {
		Questions []agentrun.Question `json:"questions"`
	}{questions})
}

func (tx *change) providerResolved(request *agentrun.Interaction) error {
	if request == nil {
		return errors.New("missing agent interaction resolution")
	}
	row, err := tx.q.GetInteraction(tx.ctx, db.GetInteractionParams{ID: request.ID, SessionID: tx.row.ID})
	if errors.Is(err, sql.ErrNoRows) || (err == nil && row.Status != string(agentrun.InteractionPending)) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read agent interaction resolution: %w", err)
	}
	return tx.resolveInteraction(&row, request.Status, "")
}

func (tx *change) cancelPending(turnID string, detached bool) error {
	rows, err := tx.q.PendingInteractions(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("read interactions to cancel: %w", err)
	}
	for index := range rows {
		row := &rows[index]
		if (detached && row.Detached != 0) || (!detached && row.TurnID == turnID) {
			if err := tx.resolveInteraction(row, agentrun.InteractionCancelled, ""); err != nil {
				return err
			}
		}
	}
	return nil
}

func (tx *change) resolveInteraction(row *db.Interaction, status agentrun.InteractionStatus, answer string) error {
	row.Status, row.Answer, row.ResolvedAt = string(status), stringValue(answer), intValue(tx.now)
	if err := tx.saveInteraction(row); err != nil {
		return err
	}
	tx.row.PendingInteractions--
	turn, err := tx.q.GetTurn(tx.ctx, row.TurnID)
	if err != nil {
		return fmt.Errorf("read resolved interaction turn: %w", err)
	}
	resource := interactionResource(row)
	return tx.event(&turn, "", string(agentrun.EventInteractionResolved), true, &resource)
}

func (tx *change) detachInteraction(row *db.Interaction) error {
	row.Detached = 1
	return tx.saveInteraction(row)
}

func (tx *change) saveInteraction(row *db.Interaction) error {
	if err := tx.q.SaveInteraction(tx.ctx, db.SaveInteractionParams{
		ID: row.ID, Status: row.Status, Detached: row.Detached,
		Answer: row.Answer, ResumeTurnID: row.ResumeTurnID, ResolvedAt: row.ResolvedAt,
	}); err != nil {
		return fmt.Errorf("save interaction: %w", err)
	}
	return nil
}

func responseForHistory(row *db.Interaction, response agentrun.Response) (agentrun.Response, error) {
	kind := agentrun.InteractionKind(row.Kind)
	if !kind.Accepts(response.Status) {
		return response, agentrun.ErrInvalidResponse
	}
	if kind == agentrun.InteractionApproval {
		if response.Scope != "" && response.Scope != agentrun.ScopeOnce && response.Scope != agentrun.ScopeSession {
			return response, agentrun.ErrInvalidResponse
		}
		return response, nil
	}
	var request struct {
		Questions []agentrun.Question `json:"questions"`
	}
	if err := json.Unmarshal([]byte(row.Payload), &request); err != nil {
		return response, fmt.Errorf("decode stored questions: %w", err)
	}
	questions := make(map[string]agentrun.Question, len(request.Questions))
	for _, q := range request.Questions {
		questions[q.ID] = q
	}
	answers := make(map[string][]string, len(response.Answers))
	for id, values := range response.Answers {
		q, ok := questions[id]
		if !ok || (!q.MultiSelect && len(values) > 1) {
			return response, agentrun.ErrInvalidResponse
		}
		// Detached answers resume as persisted conversation text without a live provider call.
		if q.Secret && row.Detached != 0 && len(values) > 0 {
			return response, agentrun.ErrInvalidResponse
		}
		if !q.Secret {
			answers[id] = values
		}
	}
	response.Answers = answers
	return response, nil
}

// Answer resolves the pending interaction. Secret values are only used by the attached delivery action.
func (s *Sessions) Answer(ctx context.Context, id, interactionID string, response agentrun.Response) (agentrun.AnswerResult, error) {
	if response.Answers == nil {
		response.Answers = map[string][]string{}
	}
	var out agentrun.AnswerResult
	err := s.change(ctx, id, false, func(tx *change) error {
		row, err := tx.q.GetInteraction(tx.ctx, db.GetInteractionParams{ID: interactionID, SessionID: id})
		if errors.Is(err, sql.ErrNoRows) || (err == nil && row.Status != string(agentrun.InteractionPending)) {
			return agentrun.ErrInteractionClosed
		}
		if err != nil {
			return fmt.Errorf("read interaction to answer: %w", err)
		}
		history, err := responseForHistory(&row, response)
		if err != nil {
			return err
		}
		answer, err := encode(history)
		if err != nil {
			return err
		}
		if err := tx.resolveInteraction(&row, response.Status, answer); err != nil {
			return err
		}
		out.Events, out.Interaction = tx.events, interactionResource(&row)
		if row.Detached != 0 {
			out.DetachedInteractions, err = tx.answeredDetached(row.TurnID)
			out.ResumeText = resumeText(out.DetachedInteractions)
			return err
		}
		if tx.row.Handle.Valid {
			out.Followup = s.answerFollowup(tx.row.Handle.String, interactionID, response)
		}
		return nil
	})
	return out, err
}

func (s *Sessions) answerFollowup(handle, interactionID string, response agentrun.Response) agentrun.Followup {
	return func(ctx context.Context) error {
		if store.InWriteTx(ctx) {
			return fmt.Errorf("deliver interaction answer: %w", store.ErrInWriteTx)
		}
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
		defer cancel()
		if err := s.runtime.Respond(ctx, handle, interactionID, response); err != nil {
			return fmt.Errorf("deliver interaction answer: %w: %w", agentrun.FailureCode(err), err)
		}
		return nil
	}
}

func (tx *change) answeredDetached(turnID string) ([]agentrun.SessionInteraction, error) {
	rows, err := tx.q.TurnInteractions(tx.ctx, turnID)
	if err != nil {
		return nil, fmt.Errorf("read detached turn interactions: %w", err)
	}
	var answered []agentrun.SessionInteraction
	for i := range rows {
		row := &rows[i]
		if row.Detached == 0 {
			continue
		}
		if row.Status == string(agentrun.InteractionPending) {
			return nil, nil
		}
		answered = append(answered, interactionResource(row))
	}
	return answered, nil
}

func (tx *change) linkResumedInteractions(turnID string, ids []string) error {
	for _, id := range ids {
		row, err := tx.q.GetInteraction(tx.ctx, db.GetInteractionParams{ID: id, SessionID: tx.row.ID})
		if err != nil {
			return fmt.Errorf("read resumed interaction: %w", err)
		}
		row.ResumeTurnID = stringValue(turnID)
		if err := tx.saveInteraction(&row); err != nil {
			return err
		}
	}
	return nil
}
