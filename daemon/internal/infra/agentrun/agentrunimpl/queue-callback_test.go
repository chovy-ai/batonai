package agentrunimpl

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestQueueRequiresRegisteredPreparer(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, false)
	writes := []func() error{
		func() error {
			_, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"input"}`)})
			return err
		},
		func() error {
			_, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueuePause})
			return err
		},
		func() error { _, err := f.s.TakeQueued(t.Context(), f.session.ID, "missing", 0); return err },
		func() error { _, err := f.s.HoldQueue(t.Context(), f.session.ID, nil); return err },
	}
	for _, write := range writes {
		if err := write(); !errors.Is(err, agentrun.ErrInvalid) {
			t.Fatalf("unregistered write=%v", err)
		}
	}
	for _, status := range []agentrun.TurnStatus{agentrun.TurnCompleted, agentrun.TurnFailed, agentrun.TurnInterrupted} {
		if _, err := f.s.Send(t.Context(), f.session.ID, &agentrun.SessionInput{Text: "direct"}); err != nil {
			t.Fatal(err)
		}
		f.complete(t, status)
	}
	if _, err := f.s.Recover(t.Context(), f.session.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.queries(t.Context()).GetQueue(t.Context(), f.session.ID); !isMissing(err) {
		t.Fatalf("unregistered queue row=%v", err)
	}
	page, err := f.s.ListEvents(t.Context(), f.session.ID, 0, 200)
	if err != nil {
		t.Fatal(err)
	}
	for i := range page.Events {
		if page.Events[i].Type == agentrun.EventQueueUpdated || page.Events[i].Type == agentrun.EventSubmissionUpdated {
			t.Fatal("unregistered owner emitted queue events")
		}
	}
	if content := f.queue(t); content.Queue.Revision != 0 || len(content.Submissions) != 0 {
		t.Fatal("unregistered queue is not empty")
	}
	states, err := f.s.QueueStates(t.Context(), []string{f.session.ID})
	if err != nil || len(states) != 0 {
		t.Fatalf("states=%+v %v", states, err)
	}
	if _, found, err := f.s.SubmissionForRequest(t.Context(), f.session.ID, "r"); err != nil || found {
		t.Fatalf("receipt=%v %v", found, err)
	}
}

func TestQueuePreparationResults(t *testing.T) {
	t.Parallel()
	for _, trigger := range []string{"submit", "next", "resume_queue", "priority_idle", "resume"} {
		for _, result := range []string{"success", "hold", "error"} {
			t.Run(trigger+"/"+result, func(t *testing.T) {
				t.Parallel()
				checkPreparationResult(t, trigger, result)
			})
		}
	}
}

type queueObserver struct {
	f          *queueFixture
	pushed     bool
	beforeJobs int
	events     []agentrun.SessionEvent
}

func (o *queueObserver) OnEvents(ctx context.Context, _ *agentrun.Session, events []agentrun.SessionEvent) error {
	o.events = append(o.events, events...)
	o.f.s.store.AfterCommit(ctx, func() { o.beforeJobs = o.f.jobs.enqueued; o.pushed = true })
	return nil
}

func TestQueueAutomaticDispatchFollowsOwnerPush(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	observer := &queueObserver{f: f}
	f.s.Observe("fixture", observer)
	f.submit(t, "running")
	f.submit(t, "waiting")
	f.complete(t, agentrun.TurnCompleted)
	if !observer.pushed || observer.beforeJobs != 0 || f.jobs.enqueued != 2 {
		t.Fatalf("push=%v before=%d jobs=%d", observer.pushed, observer.beforeJobs, f.jobs.enqueued)
	}
}

func checkPreparationResult(t *testing.T, trigger, result string) {
	t.Helper()
	f := newQueueFixture(t, true)
	if trigger == "next" {
		f.submit(t, "running")
	}
	var waiting agentrun.SubmitResult
	if trigger == "next" || trigger == "resume_queue" || trigger == "priority_idle" {
		var err error
		waiting, err = f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"waiting"}`), Deferred: true})
		if err != nil {
			t.Fatal(err)
		}
	}
	calls := len(f.prepare.calls)
	f.prepare.hold = result == "hold"
	if result == "error" {
		f.prepare.err = errs.ErrInternal
	}
	err := runPreparationTrigger(t, f, trigger, &waiting)
	// A resumed interaction must exist; successful preparation still reaches its link validation.
	expectsError := result == "error" || (trigger == "resume")
	if expectsError != (err != nil) {
		t.Fatalf("error=%v", err)
	}
	if len(f.prepare.calls) != calls+1 {
		t.Fatalf("preparation calls=%d", len(f.prepare.calls)-calls)
	}
	state := f.queue(t)
	if trigger == "next" && result == "error" {
		if !state.Queue.Paused || state.Queue.Reason.Code != agentrun.ErrQueuePaused.Code() {
			t.Fatalf("callback recovery=%+v", state.Queue)
		}
	} else if result == "hold" && trigger != "resume" {
		if len(state.Submissions) != 1 || state.Queue.Paused {
			t.Fatalf("held input=%+v", state)
		}
	}
}

func runPreparationTrigger(t *testing.T, f *queueFixture, trigger string, waiting *agentrun.SubmitResult) error {
	t.Helper()
	var err error
	switch trigger {
	case "submit":
		_, err = f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"new"}`)})
	case "resume":
		_, err = f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"resume"}`), Resumes: []string{"missing-interaction"}})
	case "next":
		err = f.s.onEvent(t.Context(), f.session.ID, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})
	case "resume_queue":
		_, err = f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueResume, Revision: waiting.Queue.Revision})
	case "priority_idle":
		_, err = f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueSendNow, Revision: waiting.Queue.Revision, SubmissionID: waiting.Submission.ID})
	}
	return err
}

// Owner callbacks may submit a delegation wake in the same transaction. The nested
// command must observe the completed turn and its saved sequence, without outer overwrite.
type wakeObserver struct {
	sessions *Sessions
	accepted agentrun.SubmitResult
}

func (o *wakeObserver) OnEvents(ctx context.Context, session *agentrun.Session, _ []agentrun.SessionEvent) error {
	var err error
	o.accepted, err = o.sessions.Submit(ctx, session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"child result","kind":"delegation"}`)})
	return err
}

func TestOwnerWakeSeesCurrentSessionAndSurvivesOuterCommit(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	first := f.submit(t, "first")
	observer := &wakeObserver{sessions: f.s}
	f.s.Observe("fixture", observer)
	f.complete(t, agentrun.TurnCompleted)
	if observer.accepted.Turn == nil || observer.accepted.Turn.Index != first.Turn.Index+1 {
		t.Fatalf("wake=%+v", observer.accepted)
	}
	current, err := f.s.Get(t.Context(), f.session.ID)
	if err != nil {
		t.Fatal(err)
	}
	prepared := f.prepare.sessions[len(f.prepare.sessions)-1]
	if prepared.ActiveTurnID != "" || current.ActiveTurnID != observer.accepted.Turn.ID {
		t.Fatalf("prepared active=%s current=%s", prepared.ActiveTurnID, current.ActiveTurnID)
	}
	last := observer.accepted.Events[len(observer.accepted.Events)-1].Seq
	if current.LastSeq != last {
		t.Fatalf("sequence=%d want %d", current.LastSeq, last)
	}
}
