package agentrunimpl

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"reflect"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

type queuePreparer struct {
	hold     bool
	err      error
	calls    []agentrun.TurnRequest
	sessions []agentrun.Session
}

func (p *queuePreparer) PrepareTurn(_ context.Context, session *agentrun.Session, request *agentrun.TurnRequest) (agentrun.TurnPreparation, error) {
	p.calls = append(p.calls, *request)
	p.sessions = append(p.sessions, *session)
	return agentrun.TurnPreparation{Hold: p.hold}, p.err
}

type queueRuntime struct {
	Runtime
	interruptErr error
	interrupted  int
	responses    []agentrun.Response
}

func (r *queueRuntime) Respond(_ context.Context, _, _ string, response agentrun.Response) error {
	r.responses = append(r.responses, response)
	return nil
}

func (r *queueRuntime) Interrupt(context.Context, string) error {
	r.interrupted++
	return r.interruptErr
}

type queueJobs struct {
	enqueued int
	jobs     []func(context.Context) error
}

func (j *queueJobs) Enqueue(_ string, job func(context.Context) error) {
	j.enqueued++
	j.jobs = append(j.jobs, job)
}

type queueFixture struct {
	s       *Sessions
	session agentrun.Session
	prepare *queuePreparer
	runtime *queueRuntime
	jobs    *queueJobs
}

func newQueueFixture(t *testing.T, registered bool) *queueFixture {
	t.Helper()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	clk, ids, logger := clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler)
	storage := newQueueStore(t, paths.Data())
	runtime, jobs, prep := &queueRuntime{}, &queueJobs{}, &queuePreparer{}
	s := NewSessions(&config.Config{Agents: config.Agents{MaxRunningTurns: config.DefaultMaxRunningTurns}}, storage, clk, ids, runtime, jobs, nil, nil, logger)
	if registered {
		s.Prepare("fixture", prep)
	}
	session, err := s.Create(t.Context(), &agentrun.CreateInput{Owner: agentrun.Owner{Kind: "fixture", ID: "owner"}, Provider: agentrun.ProviderCodex, Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault}})
	if err != nil {
		t.Fatal(err)
	}
	return &queueFixture{s: s, session: session, prepare: prep, runtime: runtime, jobs: jobs}
}

func (f *queueFixture) submit(t *testing.T, text string) agentrun.SubmitResult {
	t.Helper()
	raw, err := json.Marshal(struct {
		Text string `json:"text"`
	}{text})
	if err != nil {
		t.Fatal(err)
	}
	out, err := f.s.Submit(t.Context(), f.session.ID, &agentrun.SubmitInput{Item: raw})
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func (f *queueFixture) queue(t *testing.T) agentrun.QueueContent {
	t.Helper()
	out, err := f.s.GetQueue(t.Context(), f.session.ID)
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func (f *queueFixture) complete(t *testing.T, status agentrun.TurnStatus) {
	t.Helper()
	if err := f.s.onEvent(t.Context(), f.session.ID, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: status}); err != nil {
		t.Fatal(err)
	}
}

func TestQueueSubmitMutationsAndReceipts(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	first := f.submit(t, "running")
	if first.Turn == nil || first.Submission.Status != agentrun.SubmissionAttached || first.Queue.Revision != 2 {
		t.Fatalf("first=%+v", first)
	}
	input := &agentrun.SubmitInput{Item: json.RawMessage(`{"text":"waiting"}`), RequestID: "receipt"}
	waiting, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	replay, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil || replay.Submission.ID != waiting.Submission.ID || len(replay.Events) != 0 {
		t.Fatalf("replay=%+v %v", replay, err)
	}
	changed := *input
	changed.Item = json.RawMessage(`{"text":"different"}`)
	if _, err := f.s.Submit(t.Context(), f.session.ID, &changed); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("receipt mismatch=%v", err)
	}
	if _, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueRemove, Revision: 999, SubmissionID: waiting.Submission.ID}); !errors.Is(err, agentrun.ErrQueueRevisionMismatch) {
		t.Fatalf("stale=%v", err)
	}
	held, err := f.s.HoldQueue(t.Context(), f.session.ID, nil)
	if err != nil || !held.Queue.Paused {
		t.Fatalf("hold=%+v %v", held, err)
	}
	removed, err := f.s.TakeQueued(t.Context(), f.session.ID, waiting.Submission.ID, held.Queue.Revision)
	if err != nil || len(removed.Queue.SubmissionIDs) != 0 || !removed.Queue.Paused {
		t.Fatalf("take=%+v %v", removed, err)
	}
}

func TestQueueReplacePreservesSlotAndReceipt(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "running")
	f.submit(t, "first waiting")
	input := &agentrun.SubmitInput{Item: json.RawMessage(`{"text":"second waiting"}`), RequestID: "original-request"}
	accepted, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	params := db.GetSubmissionParams{SessionID: f.session.ID, ID: accepted.Submission.ID}
	before, err := f.s.queries(t.Context()).GetSubmission(t.Context(), params)
	if err != nil {
		t.Fatal(err)
	}
	updated, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueReplace, SubmissionID: before.ID, Revision: accepted.Queue.Revision, Item: `{"text":"edited waiting","model":"chosen","paths":[{"path":"/repo/a.go","kind":"file"}]}`})
	if err != nil || updated.Queue.Revision != accepted.Queue.Revision+1 || !reflect.DeepEqual(updated.Queue.SubmissionIDs, accepted.Queue.SubmissionIDs) {
		t.Fatalf("replace=%+v %v", updated, err)
	}
	after, err := f.s.queries(t.Context()).GetSubmission(t.Context(), params)
	if err != nil {
		t.Fatal(err)
	}
	var item map[string]json.RawMessage
	if err := json.Unmarshal([]byte(after.Item), &item); err != nil {
		t.Fatal(err)
	}
	if string(item["model"]) != `"chosen"` {
		t.Fatalf("owner fields=%s", after.Item)
	}
	after.Item = before.Item
	if after != before {
		t.Fatal("replacement changed identity, position, creation time or receipt")
	}
	replay, err := f.s.Submit(t.Context(), f.session.ID, input)
	if err != nil || replay.Submission.ID != before.ID || replay.Turn != nil {
		t.Fatalf("replay=%+v %v", replay, err)
	}
}

func TestQueueReplaceRejectionsRollback(t *testing.T) {
	t.Parallel()
	for _, scenario := range []string{"stale", "consumed", "wake", "invalid", "handoff"} {
		t.Run(scenario, func(t *testing.T) {
			t.Parallel()
			f := newQueueFixture(t, true)
			first := f.submit(t, "running")
			waiting := f.submit(t, "waiting")
			action := agentrun.QueueAction{Type: agentrun.QueueReplace, SubmissionID: waiting.Submission.ID, Revision: waiting.Queue.Revision, Item: `{"text":"replacement"}`}
			want := error(agentrun.ErrInvalid)
			switch scenario {
			case "stale":
				action.Revision--
				want = agentrun.ErrQueueRevisionMismatch
			case "consumed":
				action.SubmissionID = first.Submission.ID
				want = agentrun.ErrSubmissionNotQueued
			case "wake":
				err := f.s.store.InTx(t.Context(), func(ctx context.Context) error {
					_, err := f.s.queries(ctx).SaveQueuedItem(ctx, db.SaveQueuedItemParams{SessionID: f.session.ID, ID: waiting.Submission.ID, Item: `{"text":"child completed","kind":"delegation"}`})
					return err
				})
				if err != nil {
					t.Fatal(err)
				}
			case "invalid":
				action.Item = `{"text":""}`
			case "handoff":
				reserved, err := f.s.UpdateQueue(t.Context(), f.session.ID, &agentrun.QueueAction{Type: agentrun.QueueSendNow, SubmissionID: waiting.Submission.ID, Revision: waiting.Queue.Revision, ExpectedTurnID: first.Turn.ID})
				if err != nil {
					t.Fatal(err)
				}
				action.Revision = reserved.Queue.Revision
				want = agentrun.ErrQueueTransition
			}
			before := f.queue(t)
			if _, err := f.s.UpdateQueue(t.Context(), f.session.ID, &action); !errors.Is(err, want) {
				t.Fatalf("error=%v want=%v", err, want)
			}
			if after := f.queue(t); !reflect.DeepEqual(after, before) {
				t.Fatal("rejected edit changed queue")
			}
		})
	}
}

func TestQueueCompletionFailureRecoveryAndOrder(t *testing.T) {
	t.Parallel()
	f := newQueueFixture(t, true)
	f.submit(t, "first")
	second := f.submit(t, "second")
	f.complete(t, agentrun.TurnCompleted)
	if len(f.prepare.calls) != 2 || f.prepare.calls[1].Trigger != agentrun.TurnTriggerNext || f.prepare.sessions[1].ActiveTurnID != "" {
		t.Fatalf("preparation=%+v sessions=%+v", f.prepare.calls, f.prepare.sessions)
	}
	page, err := f.s.ListEvents(t.Context(), f.session.ID, second.Events[len(second.Events)-1].Seq, 100)
	if err != nil {
		t.Fatal(err)
	}
	types := []string{}
	for _, ev := range page.Events {
		types = append(types, ev.Type)
	}
	want := []string{string(agentrun.EventTurnCompleted), agentrun.EventMessageCreated, string(agentrun.EventTurnStarted), agentrun.EventSubmissionUpdated, agentrun.EventQueueUpdated}
	if !reflect.DeepEqual(types, want) {
		t.Fatalf("order=%v", types)
	}
	f.submit(t, "third")
	f.complete(t, agentrun.TurnFailed)
	paused := f.queue(t)
	if paused.Queue.Reason == nil || paused.Queue.Reason.Code != agentrun.ErrQueuePaused.Code() {
		t.Fatalf("failure pause=%+v", paused.Queue)
	}
	if _, err := f.s.Recover(t.Context(), f.session.ID); err != nil {
		t.Fatal(err)
	}
	recovered := f.queue(t)
	if recovered.Queue.Reason == nil || recovered.Queue.Reason.Code != agentrun.ErrDaemonRestarted.Code() || len(f.prepare.calls) != 2 {
		t.Fatalf("recovery=%+v", recovered.Queue)
	}
}
