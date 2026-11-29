package agentrunimpl

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestQueuedCapacityWaitsAndRefills(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.s.maxRunningTurns = 1
	running := f.submit(t, "occupy slot")
	other, err := f.s.Create(t.Context(), &agentrun.CreateInput{Owner: agentrun.Owner{Kind: "fixture", ID: "other"}, Provider: agentrun.ProviderCodex, Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault}})
	if err != nil {
		t.Fatal(err)
	}
	waiting, err := f.s.Submit(t.Context(), other.ID, &agentrun.SubmitInput{Item: json.RawMessage(`{"text":"wait for slot"}`)})
	if err != nil || waiting.Turn != nil || waiting.Queue.Paused || waiting.Submission.Status != agentrun.SubmissionQueued {
		t.Fatalf("wait=%+v err=%v", waiting, err)
	}
	if err := f.s.finish(t.Context(), f.session.ID, running.Turn.ID, agentrun.TurnCompleted, nil); err != nil {
		t.Fatal(err)
	}
	if err := f.s.refillQueues(t.Context()); err != nil {
		t.Fatal(err)
	}
	session, err := f.s.Get(t.Context(), other.ID)
	if err != nil || session.ActiveTurnID == "" {
		t.Fatalf("refill=%+v err=%v", session, err)
	}
	queue, err := f.s.GetQueue(t.Context(), other.ID)
	if err != nil || len(queue.Submissions) != 0 {
		t.Fatalf("queue=%+v err=%v", queue, err)
	}
}

func TestDirectSendCannotTakeSlotReservedByQueue(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.s.maxRunningTurns = 1
	f.submit(t, "reserved but not delivered")
	other, err := f.s.Create(t.Context(), &agentrun.CreateInput{Owner: agentrun.Owner{Kind: "fixture", ID: "other"}, Provider: agentrun.ProviderCodex, Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.Send(t.Context(), other.ID, &agentrun.SessionInput{Text: "direct"}); !errors.Is(err, agentrun.ErrTurnLimit) {
		t.Fatalf("direct send ignored reserved slot: %v", err)
	}
}

func TestDelayedChildCancellationDoesNotInterruptNextTurn(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "main task")
	child, err := f.s.CreateChild(t.Context(), &agentrun.CreateInput{Owner: agentrun.Owner{Kind: "fixture", ID: "child"}, Provider: agentrun.ProviderCodex, Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault}, Parent: &agentrun.ParentInput{SessionID: f.session.ID, Title: "child"}})
	if err != nil {
		t.Fatal(err)
	}
	first, err := f.s.Submit(t.Context(), child.Session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"assigned"}`)})
	if err != nil {
		t.Fatal(err)
	}
	deliver, err := f.s.CancelChild(t.Context(), f.session.ID, child.Session.ID, first.Turn.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = f.s.finish(t.Context(), child.Session.ID, first.Turn.ID, agentrun.TurnCompleted, nil); err != nil {
		t.Fatal(err)
	}
	next, err := f.s.Submit(t.Context(), child.Session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"user followup"}`)})
	if err != nil || next.Turn == nil {
		t.Fatalf("next=%+v %v", next, err)
	}
	if err = f.s.change(t.Context(), child.Session.ID, false, func(tx *change) error { tx.row.Handle = stringValue("new-provider-turn"); return nil }); err != nil {
		t.Fatal(err)
	}
	if err = deliver(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err = f.jobs.jobs[len(f.jobs.jobs)-1](t.Context()); err != nil {
		t.Fatal(err)
	}
	if f.runtime.interrupted != 0 {
		t.Fatal("delayed cancellation interrupted a newer user turn")
	}
}

func TestSystemQueuePrivacyAndOwnerNotification(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	observer := &queueObserver{f: f}
	f.s.Observe("fixture", observer)
	input := &agentrun.SubmitInput{Item: json.RawMessage(`{"text":"wake","kind":"delegation"}`), Context: "private result", NotifyOwner: true, HoldReason: agentrun.ErrDaemonRestarted}
	result, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil || result.Turn != nil || len(result.Events) != 0 || !result.Queue.Paused || result.Queue.HiddenCount != 1 || !observer.pushed {
		t.Fatalf("submit=%+v err=%v", result, err)
	}
	encoded, err := json.Marshal(observer.events)
	if err != nil || strings.Contains(string(encoded), "private result") {
		t.Fatalf("private event=%s err=%v", encoded, err)
	}
	for _, action := range []string{agentrun.QueueRemove, agentrun.QueueReplace, agentrun.QueueSendNow} {
		_, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: action, Revision: result.Queue.Revision, SubmissionID: result.Submission.ID, Item: `{"text":"user replacement"}`})
		if !errors.Is(err, agentrun.ErrInvalid) {
			t.Fatalf("%s accepted system input: %v", action, err)
		}
	}
	if _, err := f.s.TakeQueued(t.Context(), f.session.ID, result.Submission.ID, result.Queue.Revision); !errors.Is(err, agentrun.ErrInvalid) {
		t.Fatalf("take=%v", err)
	}
	amended, err := f.s.AmendSubmission(t.Context(), f.session.ID, result.Submission.ID, []byte(`{"text":"wake merged","kind":"delegation"}`), "merged private result")
	if err != nil || !amended {
		t.Fatalf("amend=%v %v", amended, err)
	}
	withdrawn, err := f.s.WithdrawSubmission(t.Context(), f.session.ID, result.Submission.ID)
	if err != nil || !withdrawn {
		t.Fatalf("withdraw=%v %v", withdrawn, err)
	}
	after := f.queue(t)
	if after.Queue.HiddenCount != 0 || !after.Queue.Paused {
		t.Fatalf("hidden withdrawal must preserve pause: %+v", after)
	}
}

func TestSystemMessagesDoNotConsumeUserQueueLimit(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "running")
	for range agentrun.MaxQueued {
		_, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"system","kind":"delegation"}`)})
		if err != nil {
			t.Fatal(err)
		}
	}
	user := f.submit(t, "user input")
	if user.Queue.HiddenCount != agentrun.MaxQueued || len(user.Queue.SubmissionIDs) != agentrun.MaxQueued+1 {
		t.Fatalf("queue=%+v", user.Queue)
	}
}

func TestSystemSubmissionRollsBackWithOwnerFailure(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	failure := errors.New("owner failed")
	f.s.Observe("fixture", failingQueueObserver{err: failure})
	_, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"wake","kind":"delegation"}`), Deferred: true, NotifyOwner: true})
	if !errors.Is(err, failure) {
		t.Fatalf("error=%v", err)
	}
	if queue := f.queue(t); len(queue.Submissions) != 0 {
		t.Fatalf("owner failure committed input: %+v", queue)
	}
}

type failingQueueObserver struct{ err error }

func (o failingQueueObserver) OnEvents(context.Context, *agentrun.Session, []agentrun.SessionEvent) error {
	return o.err
}
