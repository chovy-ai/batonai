package agentrunimpl

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestQueueLimitReorderAndPauseBoundaries(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	first := f.submit(t, "running")
	for range agentrun.MaxQueued {
		f.submit(t, "waiting")
	}
	if _, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"overflow"}`)}); !errors.Is(err, agentrun.ErrQueueFull) {
		t.Fatalf("full=%v", err)
	}
	before := f.queue(t)
	unchanged, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueReorder, Revision: before.Queue.Revision, SubmissionIDs: before.Queue.SubmissionIDs})
	if err != nil || len(unchanged.Events) != 0 || unchanged.Queue.Revision != before.Queue.Revision {
		t.Fatalf("noop reorder=%+v %v", unchanged, err)
	}
	ids := append([]string{}, before.Queue.SubmissionIDs...)
	ids[0], ids[1] = ids[1], ids[0]
	reordered, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueReorder, Revision: before.Queue.Revision, SubmissionIDs: ids})
	if err != nil || reordered.Queue.SubmissionIDs[0] != ids[0] {
		t.Fatalf("reorder=%+v %v", reordered, err)
	}
	ids[1] = ids[0]
	if _, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueReorder, Revision: reordered.Queue.Revision, SubmissionIDs: ids}); !errors.Is(err, agentrun.ErrQueueRevisionMismatch) {
		t.Fatalf("duplicate reorder=%v", err)
	}
	if _, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: []byte(`{"text":"resume"}`), Resumes: []string{"interaction"}}); !errors.Is(err, agentrun.ErrBusy) {
		t.Fatalf("busy resume=%v", err)
	}
	if err := f.s.finish(t.Context(), f.session.ID, first.Turn.ID, agentrun.TurnInterrupted, agentrun.ErrTurnInterrupted); err != nil {
		t.Fatal(err)
	}
	paused := f.queue(t)
	if !paused.Queue.Paused {
		t.Fatal("interrupted queue not paused")
	}
	held, err := f.s.HoldQueue(t.Context(), f.session.ID, nil)
	if err != nil || len(held.Events) != 0 {
		t.Fatalf("noop hold=%+v %v", held, err)
	}
	recoverable, err := f.s.ListRecoverable(t.Context(), "fixture")
	if err != nil || len(recoverable) != 1 {
		t.Fatalf("queue-only recovery=%+v %v", recoverable, err)
	}
}

func TestQueueRemovingLastErrorClearsPause(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "first")
	waiting := f.submit(t, "waiting")
	f.complete(t, agentrun.TurnFailed)
	before := f.queue(t)
	result, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueRemove, SubmissionID: waiting.Submission.ID, Revision: before.Queue.Revision})
	if err != nil || result.Queue.Paused || result.Queue.Reason != nil || len(result.Queue.SubmissionIDs) != 0 {
		t.Fatalf("remove=%+v %v", result, err)
	}
}

func TestQueueResumeTextAndSettingsEventOrder(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "first")
	err := f.s.onEvent(t.Context(), f.session.ID, &agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: &agentrun.Interaction{ID: "approval", Kind: agentrun.InteractionApproval, Approval: &agentrun.Approval{Tool: "Bash", Input: []byte(`{}`)}}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.Recover(t.Context(), f.session.ID); err != nil {
		t.Fatal(err)
	}
	answered, err := f.s.Answer(t.Context(), f.session.ID, "approval", agentrun.Response{Status: agentrun.InteractionApproved})
	if err != nil || answered.ResumeText == "" || len(answered.DetachedInteractions) != 1 {
		t.Fatalf("answer=%+v %v", answered, err)
	}
	f.prepare.hold = true
	input := &agentrun.SubmitInput{Item: []byte(`{"text":"resume"}`), Resumes: []string{"approval"}}
	if _, err := f.s.Submit(t.Context(), f.session.ID, input); !errors.Is(err, agentrun.ErrInvalid) {
		t.Fatalf("held resume=%v", err)
	}
	f.prepare.hold = false
	resumed, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil || resumed.Turn == nil {
		t.Fatalf("resume=%+v %v", resumed, err)
	}
}

type settingsPreparer struct{}

func (settingsPreparer) PrepareTurn(context.Context, *agentrun.Session, *agentrun.TurnRequest) (agentrun.TurnPreparation, error) {
	return agentrun.TurnPreparation{Settings: agentrun.SettingsPatch{Model: new("chosen")}, Events: []agentrun.AppendEvent{{Type: "owner.updated", Payload: []byte(`{"model":"chosen"}`)}}}, nil
}

func TestQueueOwnerSettingsPrecedeUserMessage(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.s.Prepare("fixture", settingsPreparer{})
	submitted := f.submit(t, "model input")
	if len(submitted.Events) != 7 || submitted.Events[2].Type != "owner.updated" || submitted.Events[3].Type != agentrun.EventMessageCreated {
		t.Fatalf("events=%+v", submitted.Events)
	}
	session, err := f.s.Get(t.Context(), f.session.ID)
	if err != nil || session.Settings.Model != "chosen" {
		t.Fatalf("settings=%+v %v", session.Settings, err)
	}
}
