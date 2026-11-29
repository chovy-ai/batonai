package agentrunimpl

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestQueuePriorityAcknowledgement(t *testing.T) {
	t.Parallel()
	for _, scenario := range []string{"running", "ended", "delivery_failed", "hold", "prepare_failed"} {
		t.Run(scenario, func(t *testing.T) {
			t.Parallel()
			checkPriorityAcknowledgement(t, scenario)
		})
	}
}

func TestQueuePriorityAcknowledgementSurvivesCancellation(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	first := f.submit(t, "running")
	waiting := f.submit(t, "urgent")
	reserved, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueSendNow, Revision: waiting.Queue.Revision, SubmissionID: waiting.Submission.ID, ExpectedTurnID: first.Turn.ID})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := reserved.Followup(ctx); err != nil {
		t.Fatal(err)
	}
	row, err := f.s.queries(t.Context()).GetQueue(t.Context(), f.session.ID)
	if err != nil || row.PriorityReady != 1 {
		t.Fatalf("cancelled acknowledgement=%+v %v", row, err)
	}
}

func checkPriorityAcknowledgement(t *testing.T, scenario string) {
	t.Helper()
	f := newQueueFixture(t, true)
	first := f.submit(t, "running")
	waiting := f.submit(t, "urgent")
	if err := f.s.change(t.Context(), f.session.ID, false, func(tx *change) error { tx.row.Handle = stringValue("handle"); return nil }); err != nil {
		t.Fatal(err)
	}
	action := &agentrun.QueueAction{Type: agentrun.QueueSendNow, SubmissionID: waiting.Submission.ID, Revision: waiting.Queue.Revision, ExpectedTurnID: "wrong"}
	if _, err := f.s.UpdateQueue(t.Context(), f.session.ID, action); !errors.Is(err, agentrun.ErrNoRunningTurn) {
		t.Fatalf("wrong turn=%v", err)
	}
	action.ExpectedTurnID = first.Turn.ID
	reserved, err := f.s.UpdateQueue(t.Context(), f.session.ID, action)
	if err != nil {
		t.Fatal(err)
	}
	if !reserved.Queue.Paused || reserved.Queue.PrioritySubmissionID != waiting.Submission.ID {
		t.Fatalf("reserved=%+v", reserved.Queue)
	}
	if scenario == "ended" || scenario == "hold" || scenario == "prepare_failed" {
		f.complete(t, agentrun.TurnCompleted)
	}
	if scenario == "delivery_failed" {
		f.runtime.interruptErr = errors.New("delivery failed")
	}
	if scenario == "hold" {
		f.prepare.hold = true
	}
	if scenario == "prepare_failed" {
		f.prepare.err = errs.ErrInternal
	}
	err = reserved.Followup(t.Context())
	if (err != nil) != (scenario == "delivery_failed" || scenario == "prepare_failed") {
		t.Fatalf("ack error=%v", err)
	}
	checkPriorityOutcome(t, f, scenario, reserved.Queue.Revision)
}

func checkPriorityOutcome(t *testing.T, f *queueFixture, scenario string, revision int64) {
	t.Helper()
	row, readErr := f.s.queries(t.Context()).GetQueue(t.Context(), f.session.ID)
	if readErr != nil {
		t.Fatal(readErr)
	}
	switch scenario {
	case "running":
		if row.PriorityReady != 1 || row.Revision != revision {
			t.Fatalf("ready=%+v", row)
		}
		f.complete(t, agentrun.TurnInterrupted)
		if state := f.queue(t); state.Queue.PrioritySubmissionID != "" || state.Queue.Paused || len(state.Submissions) != 0 {
			t.Fatalf("dispatched=%+v", state)
		}
	case "ended":
		if row.PriorityTarget.Valid || row.Paused != 0 || row.QueuedCount != 0 {
			t.Fatalf("already ended=%+v", row)
		}
	case "hold", "delivery_failed", "prepare_failed":
		if row.PriorityTarget.Valid || row.Paused == 0 || row.QueuedCount != 1 {
			t.Fatalf("held=%+v", row)
		}
	}
}
