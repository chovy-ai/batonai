package queue

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

type validationRuntime struct {
	Runtime
	writes int
}

func (r *validationRuntime) Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error) {
	r.writes++
	return contract.RuntimeSubmitResult{}, nil
}

func (r *validationRuntime) UpdateQueue(context.Context, string, *contract.QueueAction) (contract.QueueResult, error) {
	r.writes++
	return contract.QueueResult{}, nil
}

func TestUserValidationPrecedesRuntimeWrites(t *testing.T) {
	t.Parallel()
	inputs := []string{
		`{"text":""}`,
		`{"text":"x","files":[{"file_id":"same"},{"file_id":"same"}]}`,
		`{"text":"x","files":[{"file_id":""}]}`,
		`{"paths":[{"path":"relative","kind":"file"}]}`,
		`{"paths":[{"path":"/absolute","kind":"unknown"}]}`,
		`{"text":"x","references":[{"kind":"session","id":"c","offset":2}]}`,
		`{"text":"x","model":123}`,
		`{"text":"x","permission_mode":"unknown"}`,
		`{"text":"x","kind":"delegation"}`,
		`{"text":"x","child_conversation_id":"child"}`,
	}
	for _, raw := range inputs {
		q, mgr, _, rt, _ := newTestQueue()
		conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
		if err != nil {
			t.Fatal(err)
		}
		runtime := &validationRuntime{Runtime: rt}
		q.runtime = runtime
		if _, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: raw}); err == nil {
			t.Fatalf("accepted invalid input %s", raw)
		}
		if _, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{Type: contract.QueueReplace, Item: raw}); err == nil {
			t.Fatalf("accepted invalid replacement %s", raw)
		}
		if runtime.writes != 0 {
			t.Fatalf("runtime saw invalid input %s", raw)
		}
	}
}

func TestArchivedQueueEditsRemainOwnerChecks(t *testing.T) {
	t.Parallel()
	q, mgr, repo, rt, _ := newTestQueue()
	conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	row := repo.rows[conv.ID]
	row.Archived = true
	repo.rows[conv.ID] = row
	runtime := &validationRuntime{Runtime: rt}
	q.runtime = runtime
	for _, action := range []string{contract.QueueReplace, contract.QueueSendNow} {
		if _, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{Type: action, Item: `{"text":"x"}`}); !errors.Is(err, contract.ErrArchived) {
			t.Fatalf("archived %s=%v", action, err)
		}
	}
	if runtime.writes != 0 {
		t.Fatal("runtime saw archived edit")
	}
}
