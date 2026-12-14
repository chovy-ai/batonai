package repository

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestSubmitOpensTurnAndDeliversAfterCommit(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	out := h.submit(id, "  hello   world ")
	if out.Turn == nil || out.Submission.Status != contract.SubmissionAttached {
		t.Fatalf("submit result = %+v", out)
	}
	if h.agents.sendCount() != 0 {
		t.Fatal("provider input sent before the job ran")
	}
	h.drain()
	sent := h.agents.lastSend()
	if sent.inTx || sent.in.Text != "  hello   world " || !sent.in.Queued || sent.in.Launch == nil || !sent.in.Launch.DisableNativeSubagents {
		t.Fatalf("send = %+v", sent)
	}
	row := h.session(id)
	if row.Title != "hello world" || row.TitleState != contract.TitleInitial || !row.ActiveNativeSessionID.Valid {
		t.Fatalf("session after first turn = %+v", row)
	}
	native, err := h.q().GetNativeSession(t.Context(), row.ActiveNativeSessionID.String)
	if err != nil || native.Status != contract.NativePending || native.Reason != contract.NativeReasonInitial {
		t.Fatalf("native session = %+v, %v", native, err)
	}
	want := []string{
		contract.EventSubmissionUpdated, contract.EventQueueUpdated, contract.EventMessageCreated, contract.EventTurnStarted,
		contract.EventConversationUpdated, contract.EventSubmissionUpdated, contract.EventQueueUpdated,
	}
	if got := h.eventTypes(id); !slices.Equal(got, want) {
		t.Fatalf("events = %v, want %v", got, want)
	}
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: "ref-1"})
	native, err = h.q().GetNativeSession(t.Context(), row.ActiveNativeSessionID.String)
	if err != nil || native.Status != contract.NativeActive || native.NativeRef.String != "ref-1" {
		t.Fatalf("native session after ref = %+v, %v", native, err)
	}
	if got := h.eventTypes(id); len(got) != len(want) {
		t.Fatalf("native ref wrote business events: %v", got)
	}
}

func TestSubmitReceipts(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	first, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("a"), RequestID: "req-1"})
	if err != nil {
		t.Fatal(err)
	}
	again, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("a"), RequestID: "req-1"})
	if err != nil || again.Submission.ID != first.Submission.ID || again.Turn != nil {
		t.Fatalf("repeated submit = %+v, %v", again, err)
	}
	if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("b"), RequestID: "req-1"}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("different content under the same request ID = %v", err)
	}
	h.exec(`UPDATE session SET archived = 1 WHERE id = ?`, id)
	archived, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("a"), RequestID: "req-1"})
	if err != nil || archived.Submission.ID != first.Submission.ID {
		t.Fatalf("receipt after archive = %+v, %v", archived, err)
	}
	if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("c"), RequestID: "req-2"}); !errors.Is(err, contract.ErrArchived) {
		t.Fatalf("new submission to an archived session = %v", err)
	}
	if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: `{"text":""}`}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("empty item = %v", err)
	}
}

func TestQueueActions(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "running")
	a, b := h.submit(id, "a"), h.submit(id, "b")
	q := h.queue(id).Queue
	if !slices.Equal(q.SubmissionIDs, []string{a.Submission.ID, b.Submission.ID}) {
		t.Fatalf("queue = %+v", q)
	}
	if _, err := h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueuePause, Revision: q.Revision - 1}); !errors.Is(err, contract.ErrQueueRevisionMismatch) {
		t.Fatalf("stale revision = %v", err)
	}
	q, err := h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{
		Type: contract.QueueReorder, Revision: q.Revision, SubmissionIDs: []string{b.Submission.ID, a.Submission.ID},
	})
	if err != nil || !slices.Equal(q.SubmissionIDs, []string{b.Submission.ID, a.Submission.ID}) {
		t.Fatalf("reorder = %+v, %v", q, err)
	}
	q, err = h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{
		Type: contract.QueueReplace, Revision: q.Revision, SubmissionID: a.Submission.ID, Input: item("a2"),
	})
	if err != nil {
		t.Fatal(err)
	}
	content := h.queue(id)
	if !strings.Contains(string(content.Submissions[1].Input), `"a2"`) {
		t.Fatalf("replaced item = %s", content.Submissions[1].Input)
	}
	if q, err = h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueueRemove, Revision: q.Revision, SubmissionID: b.Submission.ID}); err != nil {
		t.Fatal(err)
	}
	if q, err = h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueuePause, Revision: q.Revision}); err != nil || !q.Paused {
		t.Fatalf("pause = %+v, %v", q, err)
	}
	if q, err = h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueueResume, Revision: q.Revision}); err != nil || q.Paused {
		t.Fatalf("resume = %+v, %v", q, err)
	}
	if !slices.Equal(q.SubmissionIDs, []string{a.Submission.ID}) {
		t.Fatalf("queue after remove = %+v", q)
	}
}

func TestSendNowInterruptsAndDispatchesTarget(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "running")
	a, b := h.submit(id, "a"), h.submit(id, "b")
	q := h.queue(id).Queue
	q, err := h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{
		Type: contract.QueueSendNow, Revision: q.Revision, SubmissionID: b.Submission.ID, ExpectedTurnID: running,
	})
	if err != nil {
		t.Fatal(err)
	}
	if q.PrioritySubmissionID != b.Submission.ID || !q.Paused {
		t.Fatalf("queue after send-now = %+v", q)
	}
	state, err := h.q().GetQueue(t.Context(), id)
	if err != nil || state.PriorityReady != 1 {
		t.Fatalf("priority not ready after delivery: %+v, %v", state, err)
	}
	if len(h.agents.interrupts) != 1 || !h.turn(id, running).InterruptRequestedAt.Valid {
		t.Fatal("send-now did not record and deliver the interrupt")
	}
	if _, err := h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueuePause, Revision: q.Revision}); !errors.Is(err, contract.ErrQueueTransition) {
		t.Fatalf("queue change during send-now = %v", err)
	}
	h.mustEmit(id, completed(agentrun.TurnInterrupted))
	h.drain()
	if got := h.turn(id, running); got.Status != string(contract.TurnInterrupted) || got.ErrorCode.Int64 != int64(contract.ErrTurnInterrupted.Code()) {
		t.Fatalf("interrupted turn = %+v", got)
	}
	q = h.queue(id).Queue
	if q.Paused || q.PrioritySubmissionID != "" || !slices.Equal(q.SubmissionIDs, []string{a.Submission.ID}) {
		t.Fatalf("queue after target dispatched = %+v", q)
	}
	if h.agents.lastSend().in.Text != "b" {
		t.Fatalf("dispatched %q, want the send-now target", h.agents.lastSend().in.Text)
	}
}

func TestSystemSubmissionsAreHidden(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "running")
	sent, err := h.engine.Send(t.Context(), id, &contract.SendInput{Text: "wake", Kind: contract.MessageKindDelegation, Context: "private"})
	if err != nil || sent.TurnID != "" {
		t.Fatalf("send = %+v, %v", sent, err)
	}
	q := h.queue(id).Queue
	if q.HiddenCount != 1 || len(q.SubmissionIDs) != 1 {
		t.Fatalf("queue = %+v", q)
	}
	activity, err := h.q().SessionActivity(t.Context(), id)
	if err != nil || activity.QueueCount != 0 || activity.HiddenCount != 1 {
		t.Fatalf("activity = %+v, %v", activity, err)
	}
	if _, err := h.engine.UpdateQueue(t.Context(), id, &contract.QueueAction{Type: contract.QueueRemove, Revision: q.Revision, SubmissionID: sent.SubmissionID}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("user removed a system submission: %v", err)
	}
	amended, err := h.engine.Amend(t.Context(), id, sent.SubmissionID, &contract.SendInput{Text: "wake again", Kind: contract.MessageKindDelegation, Context: "newer"})
	if err != nil || !amended {
		t.Fatalf("amend = %v, %v", amended, err)
	}
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	if got := h.agents.lastSend().in.Text; got != "wake again\n\nnewer" {
		t.Fatalf("system turn text = %q", got)
	}
	if withdrawn, err := h.engine.Withdraw(t.Context(), id, sent.SubmissionID); err != nil || withdrawn {
		t.Fatalf("withdraw of an attached submission = %v, %v", withdrawn, err)
	}
}

func TestCapacityAndRefill(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 1)
	a, b := h.mainSession(), h.mainSession()
	h.start(a, "first")
	waiting := h.submit(b, "second")
	if waiting.Turn != nil {
		t.Fatal("a turn opened beyond the running-turn limit")
	}
	h.drain()
	h.mustEmit(a, completed(agentrun.TurnCompleted))
	h.drain()
	if got := h.queue(b).Queue; len(got.SubmissionIDs) != 0 {
		t.Fatalf("waiting queue was not refilled: %+v", got)
	}
	if h.agents.lastSend().in.Text != "second" {
		t.Fatalf("refill sent %q", h.agents.lastSend().in.Text)
	}
}

func TestFailedTurnPausesQueue(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "running")
	h.submit(id, "next")
	h.mustEmit(id, &agentrun.Event{
		Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed,
		Failure: &agentrun.FailureError{Reason: agentrun.FailureRateLimit, Err: errors.New("slow down")},
	})
	h.drain()
	if got := h.turn(id, running); got.Status != string(contract.TurnFailed) || got.ErrorCode.Int64 != int64(agentrun.ErrRateLimit.Code()) {
		t.Fatalf("failed turn = %+v", got)
	}
	q := h.queue(id).Queue
	if !q.Paused || q.Reason == nil || q.Reason.Code != contract.ErrQueuePaused.Code() || len(q.SubmissionIDs) != 1 {
		t.Fatalf("queue after failure = %+v", q)
	}
	if err := h.engine.ResumeQueue(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	h.drain()
	if h.agents.lastSend().in.Text != "next" {
		t.Fatal("resume did not dispatch the queued submission")
	}
}

func TestPushesOnlyAfterCommit(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.hub.check = func(topic string, payload any) {
		data, err := json.Marshal(payload)
		if err != nil {
			t.Error(err)
			return
		}
		var push struct {
			Type  string `json:"type"`
			ToSeq int64  `json:"to_seq"`
		}
		if err := json.Unmarshal(data, &push); err != nil || push.Type != contract.PushEvents {
			return
		}
		row, err := db.New(h.store.read).GetSession(context.WithoutCancel(t.Context()), id)
		if err != nil || row.LastSeq < push.ToSeq {
			t.Errorf("%s pushed seq %d before commit (committed %d, %v)", topic, push.ToSeq, row.LastSeq, err)
		}
	}
	h.start(id, "hello")
	pushes := h.hub.all()
	topics := map[string]int{}
	for _, p := range pushes {
		topics[p.topic]++
	}
	if topics[contract.TopicConversationPrefix+id] == 0 || topics[contract.TopicConversations] == 0 {
		t.Fatalf("pushes = %+v", pushes)
	}
	before := len(pushes)
	h.exec(`UPDATE session SET archived = 1 WHERE id = ?`, id)
	if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: item("x")}); !errors.Is(err, contract.ErrArchived) {
		t.Fatal(err)
	}
	if len(h.hub.all()) != before {
		t.Fatal("a rolled-back change was pushed")
	}
}

func TestChildWritesPushNoSummary(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	parent := h.mainSession()
	child := h.insertSession(parent, parent)
	h.start(child, "work")
	for _, p := range h.hub.all() {
		if p.topic == contract.TopicConversations {
			t.Fatalf("child write pushed a summary: %+v", p)
		}
	}
	if row := h.session(child); row.Title != "" || row.LastTurnSentAt != h.session(parent).LastTurnSentAt {
		t.Fatalf("child summary fields changed: %+v", row)
	}
}

func TestSettingsEventAndProviderDefaults(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	h.agents.models = []agentrun.Model{{ID: "m-default", Default: true, DefaultReasoningEffort: "medium"}, {ID: "m-big"}}
	id := h.mainSession()
	h.exec(`UPDATE session SET model = 'm-big', reasoning_effort = 'high' WHERE id = ?`, id)
	out, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: `{"text":"go","model":"","reasoning_effort":""}`})
	if err != nil || out.Turn == nil {
		t.Fatalf("submit = %+v, %v", out, err)
	}
	h.drain()
	sent := h.agents.lastSend().in
	if sent.Model != "m-default" || sent.ReasoningEffort != "medium" {
		t.Fatalf("defaults not restored: model %q effort %q", sent.Model, sent.ReasoningEffort)
	}
	row := h.session(id)
	if row.Model.Valid || row.ReasoningEffort.Valid {
		t.Fatalf("cleared settings stored: %+v", row)
	}
	events, err := h.q().ListEvents(t.Context(), db.ListEventsParams{SessionID: id, Limit: 100})
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for i := range events {
		if events[i].Type != contract.EventConversationUpdated || !strings.Contains(events[i].Payload, "settings") {
			continue
		}
		var payload struct {
			Settings map[string]string `json:"settings"`
		}
		if err := json.Unmarshal([]byte(events[i].Payload), &payload); err != nil {
			t.Fatal(err)
		}
		found = payload.Settings["model"] == "" && payload.Settings["reasoning_effort"] == "" && len(payload.Settings) == 2
	}
	if !found {
		t.Fatalf("no settings event in %v", h.eventTypes(id))
	}
}

func TestSubmittedAttachmentsAreFetchedAndSent(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	out, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: `{"text":"read","attachments":[{"resource_id":"r1","name":"notes.txt","mime_type":"text/plain","size":3}]}`})
	if err != nil || out.Turn == nil {
		t.Fatalf("submit = %+v, %v", out, err)
	}
	h.drain()
	attachments := h.agents.lastSend().in.Attachments
	if len(attachments) != 1 || attachments[0].Path != "/attachments/r1" || attachments[0].Name != "notes.txt" || attachments[0].MimeType != "text/plain" {
		t.Fatalf("attachments = %+v", attachments)
	}
	for name, input := range map[string]string{
		"no resource id": `{"text":"x","attachments":[{"resource_id":"","name":"a","mime_type":"text/plain","size":1}]}`,
		"duplicate":      `{"text":"x","attachments":[{"resource_id":"r1","name":"notes.txt","mime_type":"text/plain","size":3},{"resource_id":"r1","name":"notes.txt","mime_type":"text/plain","size":3}]}`,
		"no name":        `{"text":"x","attachments":[{"resource_id":"r2","name":" ","mime_type":"text/plain","size":1}]}`,
	} {
		if _, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: input}); !errors.Is(err, contract.ErrInvalidItem) {
			t.Errorf("%s error = %v", name, err)
		}
	}
}

func TestUnavailableAttachmentFailsTurnAndPausesQueue(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.attach.fail(errors.New("offline"))
	out, err := h.engine.Submit(t.Context(), id, contract.SubmitInput{Input: `{"text":"read","attachments":[{"resource_id":"r1","name":"notes.txt","mime_type":"text/plain","size":3}]}`})
	if err != nil || out.Turn == nil {
		t.Fatalf("submit = %+v, %v", out, err)
	}
	h.submit(id, "next")
	failures := h.jobs.drain(t.Context())
	if len(failures) != 1 || !errors.Is(failures[0], contract.ErrAttachmentUnavailable) {
		t.Fatalf("send errors = %v", failures)
	}
	if got := h.turn(id, out.Turn.ID); got.Status != string(contract.TurnFailed) || got.ErrorCode.Int64 != int64(contract.ErrAttachmentUnavailable.Code()) {
		t.Fatalf("turn with an unavailable attachment = %+v", got)
	}
	if q := h.queue(id).Queue; !q.Paused || len(q.SubmissionIDs) != 1 {
		t.Fatalf("queue after an unavailable attachment = %+v", q)
	}
	if h.agents.sendCount() != 0 {
		t.Fatal("a turn without its attachments reached the provider")
	}
}
