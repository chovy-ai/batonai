package task_test

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
)

func TestRoundHelpersAndDerivedStatus(t *testing.T) {
	t.Parallel()
	rounds := []task.Round{
		{ChildSessionID: "c1", Number: 1, Origin: contract.OriginAssigned, SubmissionID: "s1", TurnID: "t1"},
		{ChildSessionID: "c1", Number: 2, Origin: contract.OriginWoken, SubmissionID: "w1", TurnID: "t2"},
		{ChildSessionID: "c1", Number: 3, Origin: contract.OriginAssigned, SubmissionID: "s2", Cancelled: true},
	}
	if got := task.NextRoundNumber(rounds); got != 4 {
		t.Fatalf("NextRoundNumber = %d, want 4", got)
	}
	if got := len(task.AssignedRounds(rounds)); got != 2 {
		t.Fatalf("AssignedRounds = %d, want 2", got)
	}
	if got := task.AssignedIndex(rounds, 3); got != 2 {
		t.Fatalf("AssignedIndex(3) = %d, want 2", got)
	}
	if got := task.AssignedIndex(rounds, 2); got != 0 {
		t.Fatalf("AssignedIndex(woken) = %d, want 0", got)
	}
	if !task.IsCancelledTask(rounds) {
		t.Fatal("expected IsCancelledTask = true")
	}

	r := &rounds[0]
	if got := task.DeriveStatus(r, task.TurnSnapshot{HasTurn: false, InQueue: true}); got != contract.Queued {
		t.Fatalf("queued status = %q", got)
	}
	if got := task.DeriveStatus(r, task.TurnSnapshot{HasTurn: true, TurnStatus: "interrupted", ReasonCode: 202016}); got != contract.Cancelled {
		t.Fatalf("202016 status = %q", got)
	}
	if got := task.DeriveStatus(&rounds[2], task.TurnSnapshot{HasTurn: true, TurnStatus: "completed"}); got != contract.Cancelled {
		t.Fatalf("cancelled flag status = %q", got)
	}
}
