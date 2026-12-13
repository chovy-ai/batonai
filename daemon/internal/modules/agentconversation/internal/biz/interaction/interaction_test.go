package interaction

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func now() time.Time { return time.UnixMilli(5000) }

func question(t *testing.T, detached bool) Record {
	t.Helper()
	row, err := Request(&contract.InteractionRequest{
		ID: "q1", Kind: contract.InteractionQuestion,
		Questions: []contract.Question{
			{ID: "color", Text: "Color?", Options: []contract.Option{{Label: "red"}, {Label: "blue"}}},
			{ID: "tags", Text: "Tags?", MultiSelect: true},
			{ID: "key", Text: "API key?", Secret: true},
		},
	}, "t1", now())
	if err != nil {
		t.Fatal(err)
	}
	row.Detached = detached
	return row
}

func TestRequestNormalizesPayload(t *testing.T) {
	t.Parallel()
	approval, err := Request(&contract.InteractionRequest{ID: "a1", Kind: contract.InteractionApproval, Approval: &contract.Approval{Tool: "Bash"}}, "t1", now())
	if err != nil || !strings.Contains(approval.Payload, `"paths":[]`) || approval.Status != contract.InteractionPending {
		t.Fatalf("approval = %+v, %v", approval, err)
	}
	q := question(t, false)
	if !strings.Contains(q.Payload, `"options":[]`) {
		t.Fatalf("question options must not be null: %s", q.Payload)
	}
	for name, request := range map[string]*contract.InteractionRequest{
		"nil":         nil,
		"no id":       {Kind: contract.InteractionQuestion},
		"no approval": {ID: "a", Kind: contract.InteractionApproval},
		"bad kind":    {ID: "a", Kind: "other"},
	} {
		if _, err := Request(request, "t1", now()); err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
}

func TestAnswerApproval(t *testing.T) {
	t.Parallel()
	row, err := Request(&contract.InteractionRequest{ID: "a1", Kind: contract.InteractionApproval, Approval: &contract.Approval{Tool: "Bash"}}, "t1", now())
	if err != nil {
		t.Fatal(err)
	}
	if _, err := row.Respond(contract.InteractionAnswered, `{}`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("wrong status error = %v", err)
	}
	if _, err := row.Respond(contract.InteractionApproved, `{"scope":"forever"}`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("scope error = %v", err)
	}
	if _, err := row.Respond(contract.InteractionApproved, `not json`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("json error = %v", err)
	}
	response, err := row.Respond(contract.InteractionApproved, `{"scope":"session"}`, now())
	if err != nil || response.Scope != contract.ScopeSession || row.Status != contract.InteractionApproved || row.ResolvedAt == nil {
		t.Fatalf("answer = %+v, %v, row %+v", response, err, row)
	}
	if _, err := row.Respond(contract.InteractionDeclined, `{}`, now()); !errors.Is(err, contract.ErrInteractionNotPending) {
		t.Fatalf("second answer error = %v", err)
	}
}

func TestAnswerQuestionStripsSecrets(t *testing.T) {
	t.Parallel()
	row := question(t, false)
	if _, err := row.Respond(contract.InteractionAnswered, `{"answers":{"color":["red","blue"]}}`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("single select error = %v", err)
	}
	if _, err := row.Respond(contract.InteractionAnswered, `{"answers":{"size":["x"]}}`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("unknown question error = %v", err)
	}
	response, err := row.Respond(contract.InteractionAnswered, `{"answers":{"color":["red"],"tags":["a","b"],"key":["s3cret"]}}`, now())
	if err != nil {
		t.Fatal(err)
	}
	if response.Answers["key"][0] != "s3cret" {
		t.Fatal("delivery keeps the secret")
	}
	if strings.Contains(row.Answer, "s3cret") || !strings.Contains(row.Answer, "tags") {
		t.Fatalf("stored answer = %s", row.Answer)
	}
	var stored contract.Interaction
	data, err := json.Marshal(new(row.Resource()))
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(data, &stored); err != nil || stored.ID != "q1" {
		t.Fatalf("resource round trip = %+v, %v", stored, err)
	}
}

func TestDetachedSecretAnswerIsRejected(t *testing.T) {
	t.Parallel()
	row := question(t, true)
	if _, err := row.Respond(contract.InteractionAnswered, `{"answers":{"key":["s"]}}`, now()); !errors.Is(err, contract.ErrInvalidAnswer) {
		t.Fatalf("detached secret error = %v", err)
	}
	if _, err := row.Respond(contract.InteractionAnswered, `{"answers":{"key":[],"color":["red"]}}`, now()); err != nil {
		t.Fatalf("detached answer without the secret value: %v", err)
	}
	cancelled := question(t, true)
	if _, err := cancelled.Respond(contract.InteractionCancelled, `{}`, now()); err != nil {
		t.Fatalf("detached cancel: %v", err)
	}
}

func TestPendingResourceMarshalsEmptyResolution(t *testing.T) {
	t.Parallel()
	row := question(t, false)
	data, err := json.Marshal(new(row.Resource()))
	if err != nil || !strings.Contains(string(data), `"resolved_at":""`) {
		t.Fatalf("pending resource = %s, %v", data, err)
	}
}

func TestCancellableAndAnsweredDetached(t *testing.T) {
	t.Parallel()
	rows := []Record{
		{ID: "a", TurnID: "t1", Status: contract.InteractionPending},
		{ID: "b", TurnID: "t1", Status: contract.InteractionPending, Detached: true},
		{ID: "c", TurnID: "t2", Status: contract.InteractionPending},
		{ID: "d", TurnID: "t1", Status: contract.InteractionAnswered},
	}
	if got := IDs(Cancellable(rows, "t1", false)); !slices.Equal(got, []string{"a"}) {
		t.Fatalf("turn end cancels %v", got)
	}
	if got := IDs(Cancellable(rows, "", true)); !slices.Equal(got, []string{"b"}) {
		t.Fatalf("new turn cancels %v", got)
	}
	turn := []Record{
		{ID: "x", Kind: contract.InteractionApproval, Status: contract.InteractionApproved, Detached: true, Payload: `{"tool":"Bash"}`, Answer: `{"scope":"once"}`},
		{ID: "y", Kind: contract.InteractionQuestion, Status: contract.InteractionPending, Detached: true},
		{ID: "z", Status: contract.InteractionCancelled},
	}
	if AnsweredDetached(turn) != nil {
		t.Fatal("a pending detached interaction blocks the resume")
	}
	turn[1].Status, turn[1].Payload, turn[1].Answer = contract.InteractionAnswered, `{"questions":[]}`, `{"answers":{}}`
	answered := AnsweredDetached(turn)
	if got := IDs(answered); !slices.Equal(got, []string{"x", "y"}) {
		t.Fatalf("answered = %v", got)
	}
	text := ResumeText(answered)
	if !strings.Contains(text, `The interrupted action was {"tool":"Bash"}. The user chose approved: {"scope":"once"}.`) ||
		!strings.Contains(text, `The interrupted questions were {"questions":[]}. The user's response was {"answers":{}}.`) {
		t.Fatalf("resume text = %q", text)
	}
}
