package task

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

func TestQuestionRoutingKeepsSecretAndUnavailableParentWithUser(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name, reason                   string
		secret, busy, paused, archived bool
	}{
		{name: "parent available"},
		{name: "secret", reason: "secret", secret: true},
		{name: "parent busy", reason: "parent_busy", busy: true},
		{name: "queue paused", reason: "queue_paused", paused: true},
		{name: "archived", reason: "archived", archived: true},
	}
	for tcIndex := range cases {
		tc := cases[tcIndex]
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			m, repo, rt, sc, owners := taskFixture(t)
			parent := rt.sessions["parent"]
			if tc.busy {
				parent.ActiveTurnID = "busy"
			}
			rt.sessions["parent"] = parent
			q := rt.queues["parent"]
			q.Queue.Paused = tc.paused
			rt.queues["parent"] = q
			owner := owners.states["parent"]
			owner.Archived = tc.archived
			owners.states["parent"] = owner
			raw := `{"questions":[{"id":"choice","text":"Which one?","secret":false}]}`
			if tc.secret {
				raw = `{"questions":[{"id":"secret","text":"Password","secret":true}]}`
			}
			if err := m.routeQuestion(t.Context(), &repo.tasks[0], &contract.Interaction{ID: "question", Kind: "question", Status: "pending", Request: request(t, raw)}); err != nil {
				t.Fatal(err)
			}
			got := repo.questions["child"][0]
			if got.Reason != tc.reason {
				t.Fatalf("route=%+v", got)
			}
			wantRoute, wantCalls := contract.RouteUser, 0
			if tc.reason == "" {
				wantRoute, wantCalls = contract.RouteParent, 1
			}
			if got.Route != wantRoute || len(sc.calls) != wantCalls {
				t.Fatalf("route=%+v sends=%+v", got, sc.calls)
			}
		})
	}
}

func TestParentTurnWithoutAnswerHandsOriginalQuestionToUser(t *testing.T) {
	t.Parallel()
	m, repo, _, _, _ := taskFixture(t)
	questions := []Question{{TaskID: "child", InteractionID: "question", Route: contract.RouteParent, SubmissionID: "ask"}}
	rounds := repo.rounds["child"]
	message := contract.Event{Type: "message.created", Payload: request(t, `{"submission_id":"ask","turn_id":"parent-answer"}`)}
	if err := m.parentEvent(t.Context(), &repo.tasks[0], &rounds, questions, "parent", &message); err != nil {
		t.Fatal(err)
	}
	completed := contract.Event{Type: "turn.completed", TurnID: "parent-answer"}
	if err := m.parentEvent(t.Context(), &repo.tasks[0], &rounds, questions, "parent", &completed); err != nil {
		t.Fatal(err)
	}
	got := repo.questions["child"][0]
	if got.Route != contract.RouteUser || got.Reason != "no_answer" || got.InteractionID != "question" {
		t.Fatalf("handover=%+v", got)
	}
}

func TestResolvedChildWithdrawsUnopenedParentQuestion(t *testing.T) {
	t.Parallel()
	m, repo, rt, sc, _ := taskFixture(t)
	repo.questions["child"] = []Question{{TaskID: "child", InteractionID: "question", Route: contract.RouteParent, SubmissionID: "ask"}}
	content := rt.turns["turn"]
	content.Interactions = []contract.Interaction{{ID: "question", Kind: "question", Status: "answered"}}
	rt.turns["turn"] = content
	if err := m.closeQuestions(t.Context(), &repo.tasks[0]); err != nil {
		t.Fatal(err)
	}
	if len(sc.withdrawn) != 1 || sc.withdrawn[0] != "ask" || repo.questions["child"][0].AnsweredBy != contract.RouteUser {
		t.Fatalf("withdrawn=%v question=%+v", sc.withdrawn, repo.questions["child"])
	}
}

func TestModelCannotApproveChildAction(t *testing.T) {
	t.Parallel()
	m, _, rt, _, owners := taskFixture(t)
	content := rt.turns["turn"]
	content.Interactions = []contract.Interaction{{ID: "approval", Kind: "approval", Status: "pending", Request: request(t, `{"tool":"Bash","command":"git status"}`)}}
	rt.turns["turn"] = content
	applied, err := m.Answer(t.Context(), contract.Caller{SessionID: "parent", Token: "signed"}, contract.AnswerInput{TaskID: "child", InteractionID: "approval", Answers: `{"scope":"session"}`})
	if err == nil || applied || len(owners.answers) != 0 {
		t.Fatalf("model approval=%v err=%v calls=%v", applied, err, owners.answers)
	}
}
