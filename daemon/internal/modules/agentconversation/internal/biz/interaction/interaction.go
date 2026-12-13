// Package interaction holds the rules of approvals and questions: request normalization, answer
// validation (status per kind, scopes, question IDs, single select, secrets), which pending
// interactions a turn's end or a new turn cancels, and the resume text of answered detached
// interactions.
package interaction

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// Record is one interaction row.
type Record struct {
	ID         string
	TurnID     string
	ItemID     string
	Kind       contract.InteractionKind
	Status     contract.InteractionStatus
	Detached   bool
	Payload    string
	Answer     string
	CreatedAt  time.Time
	ResolvedAt *time.Time
}

// Resource is the interaction's wire resource.
func (r *Record) Resource() contract.Interaction {
	out := contract.Interaction{
		ID: r.ID, TurnID: r.TurnID, ItemID: r.ItemID, Kind: r.Kind, Status: r.Status, Detached: r.Detached,
		CreatedAt: r.CreatedAt, ResolvedAt: r.ResolvedAt, Request: json.RawMessage(r.Payload),
	}
	if r.Answer != "" {
		out.Answer = json.RawMessage(r.Answer)
	}
	return out
}

// Pending reports whether the interaction still waits for a response.
func (r *Record) Pending() bool { return r.Status == contract.InteractionPending }

// Request normalizes a provider request into a pending record: an approval keeps non-null paths,
// questions keep non-null options. A request without an ID, or of a kind without its payload,
// fails.
func Request(request *contract.InteractionRequest, turnID string, now time.Time) (Record, error) {
	if request == nil || request.ID == "" {
		return Record{}, errors.New("missing agent interaction")
	}
	payload, err := requestPayload(request)
	if err != nil {
		return Record{}, err
	}
	return Record{
		ID: request.ID, TurnID: turnID, ItemID: request.ItemID, Kind: request.Kind,
		Status: contract.InteractionPending, Payload: payload, CreatedAt: now,
	}, nil
}

func requestPayload(request *contract.InteractionRequest) (string, error) {
	if request.Kind == contract.InteractionApproval && request.Approval != nil {
		approval := *request.Approval
		if approval.Paths == nil {
			approval.Paths = []string{}
		}
		return encode(approval)
	}
	if request.Kind != contract.InteractionQuestion {
		return "", fmt.Errorf("interaction %s of kind %q has no request", request.ID, request.Kind)
	}
	questions := append([]contract.Question{}, request.Questions...)
	for i := range questions {
		if questions[i].Options == nil {
			questions[i].Options = []contract.Option{}
		}
	}
	return encode(struct {
		Questions []contract.Question `json:"questions"`
	}{questions})
}

func encode(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode interaction: %w", err)
	}
	return string(data), nil
}

// Resolve sets a terminal status and the stored answer.
func (r *Record) Resolve(status contract.InteractionStatus, answer string, now time.Time) {
	r.Status, r.Answer, r.ResolvedAt = status, answer, &now
}

// Respond resolves a pending record with the user's answer; the first answer wins. It returns the
// unstripped response for delivery to an attached provider. A resolved record fails with
// contract.ErrInteractionNotPending; bad JSON, a status the kind does not accept, an unknown
// scope or question, several values for a single-select question, or a secret answer to a
// detached question fail with contract.ErrInvalidAnswer. Secret values are not stored.
func (r *Record) Respond(status contract.InteractionStatus, answerJSON string, now time.Time) (contract.Response, error) {
	if !r.Pending() {
		return contract.Response{}, contract.ErrInteractionNotPending
	}
	response := contract.Response{Status: status}
	if err := json.Unmarshal([]byte(answerJSON), &response); err != nil {
		return contract.Response{}, fmt.Errorf("decode interaction answer: %w: %w", contract.ErrInvalidAnswer, err)
	}
	if response.Answers == nil {
		response.Answers = map[string][]string{}
	}
	history, err := r.forHistory(response)
	if err != nil {
		return contract.Response{}, err
	}
	stored, err := encode(history)
	if err != nil {
		return contract.Response{}, err
	}
	r.Resolve(status, stored, now)
	return response, nil
}

func (r *Record) forHistory(response contract.Response) (contract.Response, error) {
	if !r.Kind.Accepts(response.Status) {
		return response, fmt.Errorf("%s does not accept %s: %w", r.Kind, response.Status, contract.ErrInvalidAnswer)
	}
	if r.Kind == contract.InteractionApproval {
		if response.Scope != "" && response.Scope != contract.ScopeOnce && response.Scope != contract.ScopeSession {
			return response, fmt.Errorf("approval scope %q: %w", response.Scope, contract.ErrInvalidAnswer)
		}
		return response, nil
	}
	var request struct {
		Questions []contract.Question `json:"questions"`
	}
	if err := json.Unmarshal([]byte(r.Payload), &request); err != nil {
		return response, fmt.Errorf("decode stored questions: %w", err)
	}
	questions := make(map[string]contract.Question, len(request.Questions))
	for _, q := range request.Questions {
		questions[q.ID] = q
	}
	answers := make(map[string][]string, len(response.Answers))
	for id, values := range response.Answers {
		q, ok := questions[id]
		if !ok || (!q.MultiSelect && len(values) > 1) {
			return response, fmt.Errorf("answer to question %q: %w", id, contract.ErrInvalidAnswer)
		}
		// A detached answer resumes as stored conversation text without a live provider call.
		if q.Secret && r.Detached && len(values) > 0 {
			return response, fmt.Errorf("secret answer to a detached question: %w", contract.ErrInvalidAnswer)
		}
		if !q.Secret {
			answers[id] = values
		}
	}
	response.Answers = answers
	return response, nil
}

// Cancellable selects the pending records to cancel: when a turn ends, those of that turn that
// are not detached; when a new turn opens (detached), every detached one.
func Cancellable(pending []Record, turnID string, detached bool) []Record {
	var out []Record
	for i := range pending {
		row := &pending[i]
		if !row.Pending() {
			continue
		}
		if (detached && row.Detached) || (!detached && !row.Detached && row.TurnID == turnID) {
			out = append(out, *row)
		}
	}
	return out
}

// AnsweredDetached returns a turn's detached interactions once every one of them is resolved, and
// nil while any is still pending.
func AnsweredDetached(turn []Record) []Record {
	var answered []Record
	for i := range turn {
		row := &turn[i]
		if !row.Detached {
			continue
		}
		if row.Pending() {
			return nil
		}
		answered = append(answered, *row)
	}
	return answered
}

// ResumeText describes answered detached interactions for the turn that continues them.
func ResumeText(records []Record) string {
	var text strings.Builder
	for i := range records {
		r := &records[i]
		switch r.Kind {
		case contract.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n", r.Payload, r.Status, r.Answer)
		case contract.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n", r.Payload, r.Answer)
		}
	}
	return text.String()
}

// IDs lists the records' IDs in order.
func IDs(records []Record) []string {
	out := make([]string, 0, len(records))
	for i := range records {
		out = append(out, records[i].ID)
	}
	return out
}
