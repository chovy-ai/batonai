package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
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
		ID: request.ID, ConversationID: tx.row.ID, TurnID: turn.ID, ItemID: stringValue(request.ItemID),
		Kind: string(request.Kind), Payload: payload, Status: string(agentrun.InteractionPending), CreatedAt: tx.now,
	}
	if err := tx.q.InsertInteraction(tx.ctx, db.InsertInteractionParams{
		ID: row.ID, ConversationID: row.ConversationID, TurnID: row.TurnID, ItemID: row.ItemID, Kind: row.Kind,
		Payload: payload, CreatedAt: row.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert agent interaction: %w", err)
	}
	tx.row.PendingInteractions++
	tx.summary = true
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
	row, err := tx.q.GetInteraction(tx.ctx, db.GetInteractionParams{ID: request.ID, ConversationID: tx.row.ID})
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
	tx.summary = true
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

// AnswerInteraction records the user's response exactly once and then delivers it.
func (s *Service) AnswerInteraction(ctx context.Context, id, interactionID string, status agentrun.InteractionStatus, jsonAnswer string) error {
	response := agentrun.Response{Status: status}
	if err := json.Unmarshal([]byte(jsonAnswer), &response); err != nil {
		return fmt.Errorf("decode interaction answer: %w: %w", biz.ErrInvalidAnswer, err)
	}
	if response.Answers == nil {
		response.Answers = map[string][]string{}
	}
	answer, err := encode(response)
	if err != nil {
		return err
	}
	var session string
	err = s.change(ctx, id, func(tx *change) error {
		row, err := tx.q.GetInteraction(tx.ctx, db.GetInteractionParams{ID: interactionID, ConversationID: id})
		if errors.Is(err, sql.ErrNoRows) || (err == nil && row.Status != string(agentrun.InteractionPending)) {
			return biz.ErrInteractionNotPending
		}
		if err != nil {
			return fmt.Errorf("read interaction to answer: %w", err)
		}
		if err := validateResponse(&row, response); err != nil {
			return err
		}
		if err := tx.resolveInteraction(&row, status, answer); err != nil {
			return err
		}
		if row.Detached != 0 {
			return s.continueDetached(tx, row.TurnID)
		}
		session = tx.row.SessionID.String
		return nil
	})
	if err != nil || session == "" {
		return err
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	if err := s.agents.Respond(ctx, session, interactionID, response); err != nil {
		return fmt.Errorf("deliver interaction answer: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}

func validateResponse(row *db.Interaction, response agentrun.Response) error {
	kind := agentrun.InteractionKind(row.Kind)
	if !kind.Accepts(response.Status) {
		return biz.ErrInvalidAnswer
	}
	if kind == agentrun.InteractionApproval {
		if response.Scope != "" && response.Scope != agentrun.ScopeOnce && response.Scope != agentrun.ScopeSession {
			return biz.ErrInvalidAnswer
		}
		return nil
	}
	var request struct {
		Questions []agentrun.Question `json:"questions"`
	}
	if err := json.Unmarshal([]byte(row.Payload), &request); err != nil {
		return fmt.Errorf("decode stored questions: %w", err)
	}
	questions := make(map[string]agentrun.Question, len(request.Questions))
	for _, q := range request.Questions {
		questions[q.ID] = q
	}
	for id, values := range response.Answers {
		q, ok := questions[id]
		if !ok || (!q.MultiSelect && len(values) > 1) {
			return biz.ErrInvalidAnswer
		}
	}
	return nil
}

func (s *Service) continueDetached(tx *change, turnID string) error {
	rows, err := tx.q.TurnInteractions(tx.ctx, turnID)
	if err != nil {
		return fmt.Errorf("read detached turn interactions: %w", err)
	}
	var text strings.Builder
	for index := range rows {
		row := &rows[index]
		if row.Detached == 0 {
			continue
		}
		if row.Status == string(agentrun.InteractionPending) {
			return nil
		}
		writeDetachedAnswer(&text, row)
	}
	item := biz.SubmitItem{Text: text.String(), Files: []biz.FileRef{}, Paths: []biz.PathRef{}}
	submission, err := s.enqueueSubmission(tx, &item)
	if err != nil {
		return err
	}
	turn, err := s.openTurn(tx, &submission, &item)
	if err != nil {
		return err
	}
	for index := range rows {
		row := &rows[index]
		if row.Detached != 0 {
			row.ResumeTurnID = stringValue(turn.ID)
			if err := tx.saveInteraction(row); err != nil {
				return err
			}
		}
	}
	return nil
}

func writeDetachedAnswer(text *strings.Builder, row *db.Interaction) {
	switch agentrun.InteractionKind(row.Kind) {
	case agentrun.InteractionApproval:
		fmt.Fprintf(text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n",
			row.Payload, row.Status, row.Answer.String)
	case agentrun.InteractionQuestion:
		fmt.Fprintf(text, "The interrupted questions were %s. The user's response was %s.\n", row.Payload, row.Answer.String)
	}
}
