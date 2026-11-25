package queue

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestSendQueuedNowLeavesDelegationsRunningAndDispatchesTarget(t *testing.T) {
	t.Parallel()
	q, mgr, convRepo, _, rt, _ := newTestQueue()
	conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	first, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"running"}`})
	if err != nil {
		t.Fatal(err)
	}
	queued, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"urgent"}`})
	if err != nil {
		t.Fatal(err)
	}

	// Wrong expected turn rejects with ErrNoRunningTurn.
	if _, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{
		Type: contract.QueueSendNow, SubmissionID: queued.Submission.ID,
		Revision: queued.Queue.Revision, ExpectedTurnID: "wrong-turn",
	}); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("wrong turn err = %v, want ErrNoRunningTurn", err)
	}

	// Matching turn interrupts with stopDelegations=false and marks priority ready while turn still active.
	res, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{
		Type: contract.QueueSendNow, SubmissionID: queued.Submission.ID,
		Revision: queued.Queue.Revision, ExpectedTurnID: first.Turn.ID,
	})
	if err != nil {
		t.Fatalf("SendNow: %v", err)
	}
	if len(rt.interruptStops) != 1 || rt.interruptStops[0] {
		t.Fatalf("queue handoff stopDelegations = %v, want [false]", rt.interruptStops)
	}
	if res.PrioritySubmissionID != queued.Submission.ID || !res.Paused {
		t.Fatalf("queue after SendNow = %+v", res)
	}
	if !convRepo.rows[conv.ID].QueuePriorityReady {
		t.Fatal("expected QueuePriorityReady to be set after interrupt delivery")
	}
}
