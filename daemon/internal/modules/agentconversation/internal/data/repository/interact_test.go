package repository

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func approval(id string) *agentrun.Event {
	return &agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: &agentrun.Interaction{
		ID: id, Kind: agentrun.InteractionApproval, Status: agentrun.InteractionPending,
		Approval: &agentrun.Approval{Tool: "Bash", Command: "ls"},
	}}
}

func question(id string, secret bool) *agentrun.Event {
	return &agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: &agentrun.Interaction{
		ID: id, Kind: agentrun.InteractionQuestion, Status: agentrun.InteractionPending,
		Questions: []agentrun.Question{{ID: "q1", Text: "token?", Secret: secret}},
	}}
}

func (h *harness) interaction(sessionID, id string) db.Interaction {
	h.t.Helper()
	row, err := h.q().GetInteraction(h.t.Context(), db.GetInteractionParams{SessionID: sessionID, ID: id})
	if err != nil {
		h.t.Fatal(err)
	}
	return row
}

func TestFirstAnswerWinsAndIsDeliveredAttached(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "run")
	h.mustEmit(id, question("i1", true))
	if err := h.engine.AnswerInteraction(t.Context(), id, "i1", contract.InteractionAnswered, `{"answers":{"q1":["s3cret"]}}`); err != nil {
		t.Fatal(err)
	}
	if len(h.agents.responds) != 1 || h.agents.responds[0].Answers["q1"][0] != "s3cret" {
		t.Fatalf("attached answer not delivered unstripped: %+v", h.agents.responds)
	}
	if row := h.interaction(id, "i1"); row.Status != string(contract.InteractionAnswered) || !row.Answer.Valid {
		t.Fatalf("answered interaction = %+v", row)
	}
	err := h.engine.AnswerInteraction(t.Context(), id, "i1", contract.InteractionAnswered, `{"answers":{"q1":["late"]}}`)
	if !errors.Is(err, contract.ErrInteractionNotPending) {
		t.Fatalf("second answer = %v", err)
	}
	if err := h.engine.AnswerInteraction(t.Context(), id, "missing", contract.InteractionApproved, `{}`); !errors.Is(err, contract.ErrInteractionNotPending) {
		t.Fatalf("unknown interaction = %v", err)
	}
}

func TestPendingInteractionsCancelledAtTurnEnd(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "run")
	h.mustEmit(id, approval("i1"))
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: &agentrun.Interaction{ID: "i1", Status: agentrun.InteractionAnswered}})
	if row := h.interaction(id, "i1"); row.Status != string(contract.InteractionCancelled) {
		t.Fatalf("withdrawn approval with an unacceptable status = %+v", row)
	}
	h.mustEmit(id, approval("i2"))
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if row := h.interaction(id, "i2"); row.Status != string(contract.InteractionCancelled) {
		t.Fatalf("pending interaction after turn end = %+v", row)
	}
	if got := h.eventTypes(id); !slices.Contains(got, contract.EventInteractionResolved) {
		t.Fatalf("events = %v", got)
	}
}

func TestDetachedAnswerResumes(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "run")
	h.mustEmit(id, question("i1", false))
	h.mustEmit(id, approval("i2"))
	h.exec(`UPDATE interaction SET detached = 1 WHERE session_id = ?`, id)
	h.mustEmit(id, completed(agentrun.TurnInterrupted))
	h.drain()
	if row := h.interaction(id, "i1"); row.Status != string(contract.InteractionPending) {
		t.Fatalf("detached interaction cancelled at turn end: %+v", row)
	}
	sends := h.agents.sendCount()
	if err := h.engine.AnswerInteraction(t.Context(), id, "i1", contract.InteractionAnswered, `{"answers":{"q1":["blue"]}}`); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if h.agents.sendCount() != sends || len(h.agents.responds) != 0 {
		t.Fatal("a resume started before every detached interaction was answered")
	}
	if err := h.engine.AnswerInteraction(t.Context(), id, "i2", contract.InteractionApproved, `{}`); err != nil {
		t.Fatal(err)
	}
	h.drain()
	text := h.agents.lastSend().in.Text
	if h.agents.sendCount() != sends+1 || !strings.Contains(text, "The interrupted action was") || !strings.Contains(text, "blue") {
		t.Fatalf("resume text = %q", text)
	}
	last, err := h.q().LatestTurn(t.Context(), id)
	if err != nil {
		t.Fatal(err)
	}
	if last.ID == running || last.Status != string(contract.TurnRunning) {
		t.Fatalf("resume turn = %+v", last)
	}
}

func TestInterruptRecordsIntentBeforeDelivery(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "run")
	h.submit(id, "next")
	h.agents.interrupt = func(string) error {
		if !h.turn(id, running).InterruptRequestedAt.Valid {
			t.Error("interrupt delivered before its intent was committed")
		}
		return nil
	}
	if err := h.engine.InterruptTurn(t.Context(), id, "other"); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("interrupt of another turn = %v", err)
	}
	if err := h.engine.InterruptTurn(t.Context(), id, running); err != nil {
		t.Fatal(err)
	}
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed, Failure: &agentrun.FailureError{Reason: agentrun.FailureProvider}})
	h.drain()
	if got := h.turn(id, running); got.Status != string(contract.TurnInterrupted) || got.ErrorCode.Int64 != int64(contract.ErrTurnInterrupted.Code()) {
		t.Fatalf("turn after interrupt = %+v", got)
	}
	if q := h.queue(id).Queue; !q.Paused || len(q.SubmissionIDs) != 1 {
		t.Fatalf("queue after interrupt = %+v", q)
	}
}

func TestInterruptWithoutProviderTurnFinishes(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "run")
	h.agents.interrupt = func(string) error { return agentrun.ErrNoRunningTurn }
	if err := h.engine.InterruptTurn(t.Context(), id, running); err != nil {
		t.Fatal(err)
	}
	if got := h.turn(id, running); got.Status != string(contract.TurnRunning) {
		t.Fatalf("turn finished inside the command: %+v", got)
	}
	h.drain()
	if got := h.turn(id, running); got.Status != string(contract.TurnInterrupted) || got.ErrorCode.Int64 != int64(contract.ErrTurnInterrupted.Code()) {
		t.Fatalf("turn after finishInterrupt = %+v", got)
	}
}

func TestCancelChildRecordsParentStop(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	parent := h.mainSession()
	child := h.insertSession(parent, parent)
	running := h.start(child, "work")
	h.submit(child, "more")
	other := h.mainSession()
	if err := h.engine.CancelChild(t.Context(), other, child, running); !errors.Is(err, contract.ErrDelegationNotFound) {
		t.Fatalf("cancel by another parent = %v", err)
	}
	if err := h.engine.CancelChild(t.Context(), parent, child, "other"); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("cancel of another turn = %v", err)
	}
	if err := h.engine.CancelChild(t.Context(), parent, child, running); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if q := h.queue(child).Queue; q.Paused || len(h.agents.interrupts) != 1 {
		t.Fatalf("child queue after cancel = %+v, interrupts %v", q, h.agents.interrupts)
	}
	h.mustEmit(child, completed(agentrun.TurnInterrupted))
	h.drain()
	if got := h.turn(child, running); got.Status != string(contract.TurnInterrupted) || got.ErrorCode.Int64 != int64(contract.ErrCancelledByParent.Code()) {
		t.Fatalf("cancelled child turn = %+v", got)
	}
}

func TestSteerDeliversFirst(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	if _, err := h.engine.Steer(t.Context(), id, item("early")); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("steer without a turn = %v", err)
	}
	h.start(id, "run")
	before := len(h.eventTypes(id))
	h.agents.steerErr = &agentrun.FailureError{Reason: agentrun.FailureTransport}
	if _, err := h.engine.Steer(t.Context(), id, item("lost")); err == nil {
		t.Fatal("failed steer succeeded")
	}
	if len(h.eventTypes(id)) != before {
		t.Fatal("a failed steer wrote a message")
	}
	h.agents.steerErr = nil
	msg, err := h.engine.Steer(t.Context(), id, item("turn left"))
	if err != nil || !msg.Steered || msg.Text != "turn left" {
		t.Fatalf("steer = %+v, %v", msg, err)
	}
	if steer := h.agents.steers[len(h.agents.steers)-1]; steer.inTx || steer.in.Text != "turn left" {
		t.Fatalf("steer call = %+v", steer)
	}
	if got := h.eventTypes(id); got[len(got)-1] != contract.EventMessageCreated {
		t.Fatalf("events after steer = %v", got)
	}
}
