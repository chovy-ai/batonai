package task

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type testRepo struct {
	Repo
	tasks     []Record
	rounds    map[string][]Round
	questions map[string][]Question
	grants    []Grant
	uses      map[string][]contract.GrantUse
}

func (r *testRepo) Task(_ context.Context, id string) (Record, error) {
	for vIndex := range r.tasks {
		v := r.tasks[vIndex]
		if v.ID == id {
			return v, nil
		}
	}
	return Record{}, contract.ErrTaskNotFound
}
func (r *testRepo) Tasks(context.Context) ([]Record, error) { return r.tasks, nil }
func (r *testRepo) Rounds(_ context.Context, id string) ([]Round, error) {
	return append([]Round{}, r.rounds[id]...), nil
}

func (r *testRepo) SaveRound(_ context.Context, v *Round) error {
	for i := range r.rounds[v.TaskID] {
		old := &r.rounds[v.TaskID][i]
		if old.Number == v.Number {
			r.rounds[v.TaskID][i] = *v
			return nil
		}
	}
	r.rounds[v.TaskID] = append(r.rounds[v.TaskID], *v)
	return nil
}

func (r *testRepo) Questions(_ context.Context, id string) ([]Question, error) {
	return append([]Question{}, r.questions[id]...), nil
}

func (r *testRepo) SaveQuestion(_ context.Context, v *Question) error {
	for i := range r.questions[v.TaskID] {
		old := &r.questions[v.TaskID][i]
		if old.InteractionID == v.InteractionID {
			r.questions[v.TaskID][i] = *v
			return nil
		}
	}
	r.questions[v.TaskID] = append(r.questions[v.TaskID], *v)
	return nil
}
func (r *testRepo) Grants(context.Context, string) ([]Grant, error) { return r.grants, nil }
func (r *testRepo) SaveGrant(_ context.Context, v Grant) error {
	r.grants = append(r.grants, v)
	return nil
}

func (r *testRepo) GrantUses(_ context.Context, id string) ([]contract.GrantUse, error) {
	return r.uses[id], nil
}

func (r *testRepo) SaveGrantUse(_ context.Context, id string, v contract.GrantUse) error {
	r.uses[id] = append(r.uses[id], v)
	return nil
}

type testRuntime struct {
	Runtime
	sessions map[string]contract.Session
	turns    map[string]contract.TurnContent
	pages    map[string]contract.TurnPage
	queues   map[string]contract.QueueContent
}

func (r *testRuntime) Get(_ context.Context, id string) (contract.Session, error) {
	return r.sessions[id], nil
}

func (r *testRuntime) ReadTurn(_ context.Context, _, turn string) (contract.TurnContent, error) {
	return r.turns[turn], nil
}

func (r *testRuntime) ListTurns(_ context.Context, id string, _ int64, _ int32) (contract.TurnPage, error) {
	return r.pages[id], nil
}

func (r *testRuntime) GetQueue(_ context.Context, id string) (contract.QueueContent, error) {
	return r.queues[id], nil
}

type testOwners struct {
	Owners
	states  map[string]OwnerState
	answers []string
	resumed []string
	runtime *testRuntime
}

func (o *testOwners) State(_ context.Context, s *contract.Session) (OwnerState, error) {
	return o.states[s.ID], nil
}

func (o *testOwners) Answer(_ context.Context, _ *contract.Session, id, status, answer string) error {
	o.answers = append(o.answers, id+":"+status+":"+answer)
	for turn := range o.runtime.turns {
		v := o.runtime.turns[turn]
		for i := range v.Interactions {
			if v.Interactions[i].ID == id {
				switch status {
				case "approved":
					v.Interactions[i].Status = "approved"
				case "answered":
					v.Interactions[i].Status = "answered"
				default:
					v.Interactions[i].Status = "declined"
				}
			}
		}
		o.runtime.turns[turn] = v
	}
	return nil
}

func (o *testOwners) UpdateQueue(_ context.Context, s *contract.Session, _ *contract.QueueAction) error {
	o.resumed = append(o.resumed, s.ID)
	q := o.runtime.queues[s.ID]
	q.Queue.Paused = false
	o.runtime.queues[s.ID] = q
	return nil
}

type contextCall struct {
	id    string
	input contract.ContextInput
}
type testContext struct {
	Context
	calls     []contextCall
	amended   []contextCall
	withdrawn []string
	results   map[string]contract.Result
	rt        *testRuntime
	immediate bool
}

func (s *testContext) Send(_ context.Context, id string, in *contract.ContextInput) (contract.ContextResult, error) {
	s.calls = append(s.calls, contextCall{id, *in})
	sub := fmt.Sprintf("system-%d", len(s.calls))
	out := contract.ContextResult{SubmissionID: sub}
	if s.immediate {
		out.TurnID = "immediate"
	} else {
		q := s.rt.queues[id]
		q.Submissions = append(q.Submissions, contract.Submission{ID: sub})
		s.rt.queues[id] = q
	}
	return out, nil
}

func (s *testContext) Amend(_ context.Context, id, _ string, in *contract.ContextInput) (bool, error) {
	s.amended = append(s.amended, contextCall{id, *in})
	return true, nil
}

func (s *testContext) Withdraw(_ context.Context, _, id string) (bool, error) {
	s.withdrawn = append(s.withdrawn, id)
	return true, nil
}

func (s *testContext) ReadResult(_ context.Context, _, turn string) (contract.Result, error) {
	return s.results[turn], nil
}

type testTx struct{ pending []func(context.Context) }

func (t *testTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := fn(ctx); err != nil {
		t.pending = nil
		return err
	}
	for fIndex := range t.pending {
		f := t.pending[fIndex]
		f(ctx)
	}
	t.pending = nil
	return nil
}

func (t *testTx) AfterCommit(_ context.Context, f func(context.Context)) {
	t.pending = append(t.pending, f)
}

type testPublisher struct{ states []contract.TaskState }

func (p *testPublisher) Publish(_ context.Context, s *contract.TaskState) {
	p.states = append(p.states, *s)
}

type testTokens struct{}

func (testTokens) Verify(string, string) bool { return true }

func taskFixture(t *testing.T) (*Manager, *testRepo, *testRuntime, *testContext, *testOwners) {
	t.Helper()
	at := time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC)
	repo := &testRepo{tasks: []Record{{ID: "child", ParentID: "parent", TargetKind: "provider", TargetID: "codex", Title: "Review", CreatedAt: at}}, rounds: map[string][]Round{"child": {{TaskID: "child", Number: 1, SubmissionID: "assigned", TurnID: "turn", Status: contract.Running, CreatedAt: at, UpdatedAt: at}}}, questions: map[string][]Question{}, uses: map[string][]contract.GrantUse{}}
	rt := &testRuntime{sessions: map[string]contract.Session{"parent": {ID: "parent", Kind: "main"}, "child": {ID: "child", Kind: "delegation", ParentSessionID: "parent"}}, turns: map[string]contract.TurnContent{"turn": {}}, pages: map[string]contract.TurnPage{}, queues: map[string]contract.QueueContent{}}
	sc := &testContext{rt: rt, results: map[string]contract.Result{}}
	owners := &testOwners{runtime: rt, states: map[string]OwnerState{"parent": {Owner: contract.Owner{Kind: "agentconversation", ID: "parent-conversation"}, CanDelegate: true}, "child": {Owner: contract.Owner{Kind: "agentconversation", ID: "child-conversation"}}}}
	m := New(repo, &testTx{}, rt, sc, owners, testTokens{}, nil, &testPublisher{}, clock.NewManual(at), slog.New(slog.DiscardHandler))
	return m, repo, rt, sc, owners
}

func request(t *testing.T, raw string) json.RawMessage {
	t.Helper()
	if !json.Valid([]byte(raw)) {
		t.Fatal("invalid test JSON")
	}
	return json.RawMessage(raw)
}
