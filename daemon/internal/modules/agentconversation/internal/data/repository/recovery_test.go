package repository

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func backgroundTask(id string, status agentrun.ItemStatus) *agentrun.Event {
	return &agentrun.Event{Type: agentrun.EventBackgroundTask, Task: &agentrun.BackgroundTask{
		NativeID: id, Description: "watch", Status: status, Started: true,
	}}
}

func TestRecoveryInterruptsAndPauses(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "run")
	h.mustEmit(id, question("i1", false))
	h.mustEmit(id, backgroundTask("task-1", agentrun.ItemInProgress))
	h.submit(id, "next")
	if got, err := h.engine.Get(t.Context(), id); err != nil || got.BackgroundTasks != 1 || got.PendingInteractions != 1 {
		t.Fatalf("session before recovery = %+v, %v", got, err)
	}
	root := h.mainSession()
	child := h.insertSession(root, root)
	cancelled := h.start(child, "child work")
	if err := h.engine.CancelChild(t.Context(), root, child, cancelled); err != nil {
		t.Fatal(err)
	}
	h.drain()
	idle := h.mainSession()
	sends := h.agents.sendCount()

	if err := h.engine.Recover(t.Context()); err != nil {
		t.Fatal(err)
	}
	h.drain()
	restarted := int64(contract.ErrDaemonRestarted.Code())
	if got := h.turn(id, running); got.Status != string(contract.TurnInterrupted) || got.ErrorCode.Int64 != restarted {
		t.Fatalf("recovered turn = %+v", got)
	}
	q := h.queue(id).Queue
	if !q.Paused || q.Reason == nil || int64(q.Reason.Code) != restarted || len(q.SubmissionIDs) != 1 {
		t.Fatalf("recovered queue = %+v", q)
	}
	if h.agents.sendCount() != sends {
		t.Fatal("recovery advanced the queue")
	}
	got, err := h.engine.Get(t.Context(), id)
	if err != nil || got.BackgroundTasks != 0 || got.RunningTurnID != "" {
		t.Fatalf("session after recovery = %+v, %v", got, err)
	}
	if row := h.interaction(id, "i1"); row.Status != string(contract.InteractionPending) || row.Detached != 1 {
		t.Fatalf("recovered interaction = %+v", row)
	}
	state, err := h.engine.State(t.Context(), id)
	if err != nil || !state.InterruptedByRestart || int64(state.PauseCode) != restarted {
		t.Fatalf("recovered state = %+v, %v", state, err)
	}
	if got := h.turn(child, cancelled); got.ErrorCode.Int64 != int64(contract.ErrCancelledByParent.Code()) {
		t.Fatalf("parent stop lost in recovery: %+v", got)
	}
	if q := h.queue(idle).Queue; q.Paused {
		t.Fatalf("idle session paused by recovery: %+v", q)
	}
	h.answerAfterRestart(id, sends)
}

// answerAfterRestart answers the detached question i1 and expects a resume turn.
func (h *harness) answerAfterRestart(id string, sends int) {
	h.t.Helper()
	if err := h.engine.AnswerInteraction(h.t.Context(), id, "i1", contract.InteractionAnswered, `{"answers":{"q1":["blue"]}}`); err != nil {
		h.t.Fatalf("answer a detached interaction after restart: %v", err)
	}
	h.drain()
	if row := h.interaction(id, "i1"); row.Status != string(contract.InteractionAnswered) {
		h.t.Fatalf("answered interaction = %+v", row)
	}
	if last := h.agents.lastSend().in.Text; h.agents.sendCount() != sends+1 || !strings.Contains(last, "blue") {
		h.t.Fatalf("detached answer did not resume: %q", last)
	}
}

func TestEventPurgeKeepsCompletionPosition(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	turnID := h.start(id, "old")
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	completion := h.session(id).CompletionSeq
	title := "renamed"
	if err := h.engine.UpdateConversation(t.Context(), id, contract.ConversationPatch{Title: &title}); err != nil {
		t.Fatal(err)
	}
	h.clock.Advance(conversation.EventRetention + time.Minute)
	h.start(id, "new")
	before := len(h.eventTypes(id))
	h.engine.SchedulePurge(t.Context())
	h.drain()
	after := h.eventTypes(id)
	if len(after) >= before {
		t.Fatalf("purge kept every event: %d of %d", len(after), before)
	}
	expired, err := h.engine.ListEvents(t.Context(), id, 0, 0)
	if err != nil || !expired.Expired || len(expired.Events) != 0 {
		t.Fatalf("events after an expired seq = %+v, %v", expired, err)
	}
	rows, err := h.q().ListEvents(t.Context(), db.ListEventsParams{SessionID: id, Seq: 0, Limit: 1000})
	if err != nil || len(rows) == 0 || rows[0].Seq <= completion+1 {
		t.Fatalf("purge kept an expired event: %+v, %v", rows, err)
	}
	// The completion position lives on the session row, not in the purged event.
	if row := h.session(id); row.CompletedTurnID.String != turnID || row.CompletionSeq != completion {
		t.Fatalf("completion position after the purge = %q/%d", row.CompletedTurnID.String, row.CompletionSeq)
	}
	if gap, err := h.engine.ListEvents(t.Context(), id, completion, 0); err != nil || !gap.Expired {
		t.Fatalf("events across the purged gap = %+v, %v", gap, err)
	}
	page, err := h.engine.ListEvents(t.Context(), id, rows[0].Seq-1, 0)
	if err != nil || page.Expired || len(page.Events) != len(after) || page.Events[0].Seq != rows[0].Seq {
		t.Fatalf("retained events = %+v, %v", page, err)
	}
	if err := h.engine.MarkCompletionRead(t.Context(), id, contract.CompletionPosition{TurnID: turnID, Seq: completion}); err != nil {
		t.Fatalf("mark the purged completion read: %v", err)
	}
	current, err := h.engine.ListEvents(t.Context(), id, page.LastSeq+1, 0)
	if err != nil || current.Expired || len(current.Events) != 0 {
		t.Fatalf("events at the head = %+v, %v", current, err)
	}
}

func TestModelFacingReadsAreBounded(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	turnID := h.start(id, "do")
	long := strings.Repeat("x", contract.MaxResultBytes+10)
	zero := 0
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "a1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: &long,
	}})
	for _, step := range []string{"c1", "c2", "c3"} {
		h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
			ID: step, Kind: agentrun.ItemCommand, Status: agentrun.ItemCompleted, Command: "ls " + step, Output: long, ExitCode: &zero,
		}})
	}
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "f1", Kind: agentrun.ItemFileChange, Status: agentrun.ItemCompleted,
		Changes: &[]agentrun.FileEdit{{Path: "a.go", Kind: agentrun.FileUpdate, Diff: long}},
	}})
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()

	result, err := h.engine.ReadResult(t.Context(), id, turnID)
	if err != nil || result.Status != contract.TurnCompleted || result.Text == "" || len(result.Text) > contract.MaxResultBytes {
		t.Fatalf("result = %s (%d bytes), %v", result.Status, len(result.Text), err)
	}
	page, err := h.engine.ListSteps(t.Context(), id, turnID, "", 2)
	if err != nil || len(page.Steps) != 2 || page.Steps[0].ID != "c1" || page.NextAfter != "c2" {
		t.Fatalf("first step page = %+v, %v", page, err)
	}
	rest, err := h.engine.ListSteps(t.Context(), id, turnID, page.NextAfter, 2)
	if err != nil || len(rest.Steps) != 2 || rest.Steps[1].ID != "f1" || rest.NextAfter != "" {
		t.Fatalf("second step page = %+v, %v", rest, err)
	}
	detail, err := h.engine.ReadStep(t.Context(), id, "c1")
	if err != nil || detail.Command != "ls c1" || detail.Output == "" || len(detail.Output) > contract.MaxDetailBytes {
		t.Fatalf("command step = %d output bytes, %v", len(detail.Output), err)
	}
	change, err := h.engine.ReadStep(t.Context(), id, "f1")
	if err != nil || len(change.Changes) != 1 || len(change.Changes[0].Diff) > contract.MaxDetailBytes {
		t.Fatalf("file change step = %+v, %v", change.Step, err)
	}
	messages, err := h.engine.ReadTurnMessages(t.Context(), id, turnID)
	if err != nil || len(messages) != 1 || messages[0].Text != "do" {
		t.Fatalf("turn messages = %+v, %v", messages, err)
	}
	other := h.mainSession()
	for name, err := range map[string]error{
		"result of another session's turn": second(h.engine.ReadResult(t.Context(), other, turnID)),
		"steps of an unknown turn":         second(h.engine.ListSteps(t.Context(), id, "missing", "", 0)),
		"messages of an unknown turn":      second(h.engine.ReadTurnMessages(t.Context(), id, "")),
	} {
		if !errors.Is(err, contract.ErrTurnNotFound) {
			t.Fatalf("%s = %v", name, err)
		}
	}
	for name, err := range map[string]error{
		"steps after an unknown step": second(h.engine.ListSteps(t.Context(), id, turnID, "missing", 0)),
		"a reply read as a step":      second(h.engine.ReadStep(t.Context(), id, "a1")),
		"an unknown step":             second(h.engine.ReadStep(t.Context(), id, "missing")),
	} {
		if !errors.Is(err, contract.ErrStepNotFound) {
			t.Fatalf("%s = %v", name, err)
		}
	}
}

func second[T any](_ T, err error) error { return err }
