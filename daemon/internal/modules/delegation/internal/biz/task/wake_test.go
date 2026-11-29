package task

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

func TestFinishedRoundsMergeIntoOneQueuedWake(t *testing.T) {
	t.Parallel()
	m, repo, rt, sc, _ := taskFixture(t)
	round := repo.rounds["child"][0]
	round.Status = contract.Completed
	repo.rounds["child"][0] = round
	sc.results["turn"] = contract.Result{Status: "completed", Text: "First result"}
	if err := m.wake(t.Context(), "parent"); err != nil {
		t.Fatal(err)
	}
	second := round
	second.Number = 2
	second.SubmissionID = "assigned-2"
	second.TurnID = "turn-2"
	repo.rounds["child"] = append(repo.rounds["child"], second)
	rt.turns["turn-2"] = contract.TurnContent{}
	sc.results["turn-2"] = contract.Result{Status: "completed", Text: "Second result"}
	if err := m.wake(t.Context(), "parent"); err != nil {
		t.Fatal(err)
	}
	if len(sc.calls) != 1 || len(sc.amended) != 1 {
		t.Fatalf("send=%d amend=%d", len(sc.calls), len(sc.amended))
	}
	context := sc.amended[0].input.Context
	if !strings.Contains(context, "First result") || !strings.Contains(context, "Second result") || !strings.Contains(context, "All sub-tasks have ended") {
		t.Fatalf("wake context=%s", context)
	}
	if repo.rounds["child"][0].WakeSubmissionID != repo.rounds["child"][1].WakeSubmissionID {
		t.Fatal("results were not merged")
	}
	if repo.rounds["child"][0].ReportedAt != nil {
		t.Fatal("queued result was prematurely reported")
	}
}

func TestImmediateWakeMarksReportedAndArchivedParentGetsNoWake(t *testing.T) {
	t.Parallel()
	for _, archived := range []bool{false, true} {
		m, repo, _, sc, owners := taskFixture(t)
		repo.rounds["child"][0].Status = contract.Completed
		owner := owners.states["parent"]
		owner.Archived = archived
		owners.states["parent"] = owner
		sc.immediate = true
		if err := m.wake(t.Context(), "parent"); err != nil {
			t.Fatal(err)
		}
		if archived {
			if len(sc.calls) != 0 {
				t.Fatal("archived parent received a wake")
			}

			continue
		}

		if repo.rounds["child"][0].ReportedAt == nil {
			t.Fatal("immediate result was not marked reported")
		}
		if err := m.wake(t.Context(), "parent"); err != nil {
			t.Fatal(err)
		}
		if len(sc.calls) != 1 {
			t.Fatal("reported result was sent twice")
		}
	}
}

func TestRestartContinuationRunsOnceWithCurrentParentPermission(t *testing.T) {
	t.Parallel()
	m, repo, rt, sc, owners := taskFixture(t)
	parent := rt.sessions["parent"]
	parent.Settings.PermissionMode = "manual"
	rt.sessions["parent"] = parent
	content := rt.turns["turn"]
	content.Turn.Status = "interrupted"
	content.Turn.Reason = &contract.Reason{Code: 202014}
	rt.turns["turn"] = content
	q := rt.queues["child"]
	q.Queue.Paused = true
	rt.queues["child"] = q
	round := repo.rounds["child"][0]
	if err := m.finish(t.Context(), &repo.tasks[0], &round, false); err != nil {
		t.Fatal(err)
	}
	if len(sc.calls) != 0 {
		t.Fatal("live event started restart recovery")
	}
	sc.immediate = true
	if err := m.finish(t.Context(), &repo.tasks[0], &round, true); err != nil {
		t.Fatal(err)
	}
	if len(sc.calls) != 1 || sc.calls[0].input.PermissionMode != "manual" || !round.Continued || round.SubmissionID != "assigned" || round.ContinueSubmissionID == "" || len(owners.resumed) != 1 {
		t.Fatalf("round=%+v calls=%+v resumed=%v", round, sc.calls, owners.resumed)
	}
	rt.turns["immediate"] = content
	if err := m.finish(t.Context(), &repo.tasks[0], &round, true); err != nil {
		t.Fatal(err)
	}
	if len(sc.calls) != 1 || round.Status != contract.Interrupted {
		t.Fatalf("second recovery round=%+v calls=%+v", round, sc.calls)
	}
}

func TestQueuedContinuationBindsItsOwnTurn(t *testing.T) {
	t.Parallel()
	m, repo, rt, _, _ := taskFixture(t)
	round := repo.rounds["child"][0]
	round.Status = contract.Queued
	round.TurnID = ""
	round.Continued = true
	round.ContinueSubmissionID = "continuation"
	original := rt.turns["turn"]
	original.Turn.ID = "turn"
	original.Turn.Index = 1
	original.Messages = []contract.Message{{SubmissionID: "assigned"}}
	continued := original
	continued.Turn.ID = "continued"
	continued.Turn.Index = 2
	continued.Messages = []contract.Message{{SubmissionID: "continuation"}}
	rt.pages["child"] = contract.TurnPage{Turns: []contract.TurnContent{original, continued}}
	if err := m.recoverQueued(t.Context(), &repo.tasks[0], &round); err != nil {
		t.Fatal(err)
	}
	if round.TurnID != "continued" || round.SubmissionID != "assigned" || round.Status != contract.Running {
		t.Fatalf("recovered=%+v", round)
	}
}

func TestUserFollowupDoesNotReplaceTrackedAssignment(t *testing.T) {
	t.Parallel()
	m, repo, _, _, _ := taskFixture(t)
	round := repo.rounds["child"][0]
	round.Status = contract.Queued
	round.TurnID = ""
	event := contract.Event{Type: "message.created", Payload: request(t, `{"submission_id":"user-message","turn_id":"user-turn"}`)}
	if err := m.childEvent(t.Context(), &repo.tasks[0], &round, &event); err != nil {
		t.Fatal(err)
	}
	if round.Status != contract.Queued || round.TurnID != "" {
		t.Fatalf("user followup changed assignment=%+v", round)
	}
	event.Payload = request(t, `{"submission_id":"assigned","turn_id":"assigned-turn"}`)
	if err := m.childEvent(t.Context(), &repo.tasks[0], &round, &event); err != nil {
		t.Fatal(err)
	}
	if round.TurnID != "assigned-turn" || round.Status != contract.Running {
		t.Fatalf("assignment not bound=%+v", round)
	}
}
