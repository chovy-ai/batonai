package agentrunimpl

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestAnswerOmitsSecretValuesFromHistoryAndReplay(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "first")
	id := f.session.ID
	if err := f.s.change(t.Context(), id, false, func(tx *change) error {
		tx.row.Handle = stringValue("test-provider")
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	err := f.s.onEvent(t.Context(), id, &agentrun.Event{
		Type: agentrun.EventInteractionRequested,
		Interaction: &agentrun.Interaction{
			ID: "question", Kind: agentrun.InteractionQuestion,
			Questions: []agentrun.Question{{ID: "public"}, {ID: "secret", Secret: true}},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	answer := agentrun.Response{
		Status:  agentrun.InteractionAnswered,
		Answers: map[string][]string{"public": {"ordinary-note"}, "secret": {"synthetic-private-value"}},
	}
	result, err := f.s.Answer(t.Context(), id, "question", answer)
	if err != nil {
		t.Fatal(err)
	}
	check := func(stored string) {
		t.Helper()
		if strings.Contains(stored, "synthetic-private-value") || !strings.Contains(stored, "ordinary-note") {
			t.Fatal("answer history must contain the ordinary value and omit the secret value")
		}
	}
	check(string(result.Interaction.Answer))
	for _, event := range result.Events {
		if event.Type == string(agentrun.EventInteractionResolved) {
			check(string(event.Payload))
		}
	}
	if result.Followup == nil {
		t.Fatal("missing live provider delivery")
	}
	if err := result.Followup(t.Context()); err != nil {
		t.Fatal(err)
	}
	if len(f.runtime.responses) != 1 || !slices.Equal(f.runtime.responses[0].Answers["secret"], []string{"synthetic-private-value"}) {
		t.Fatal("the live provider did not receive the secret value")
	}
}

func TestDetachedQuestionDoesNotResumeWithSecretAnswers(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "first")
	id := f.session.ID
	if err := f.s.onEvent(t.Context(), id, &agentrun.Event{
		Type: agentrun.EventInteractionRequested,
		Interaction: &agentrun.Interaction{
			ID: "question", Kind: agentrun.InteractionQuestion,
			Questions: []agentrun.Question{{ID: "secret", Secret: true}},
		},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.Recover(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.Answer(t.Context(), id, "question", agentrun.Response{
		Status:  agentrun.InteractionAnswered,
		Answers: map[string][]string{"secret": {"synthetic-private-value"}},
	}); !errors.Is(err, agentrun.ErrInvalidResponse) {
		t.Fatalf("answering a detached secret question: %v", err)
	}
	result, err := f.s.Answer(t.Context(), id, "question", agentrun.Response{Status: agentrun.InteractionCancelled})
	if err != nil || result.Followup != nil || len(result.DetachedInteractions) != 1 {
		t.Fatalf("cancel detached question: %+v, %v", result, err)
	}
}
