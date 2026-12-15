package commandqueueimpl

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"sync"
	"testing"
	"testing/synctest"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
	agentsandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1/agentsandboxv1connect"
)

type fakeServer struct {
	mu      sync.Mutex
	claims  map[string]string
	claimed []string
	failed  []string
	pending []commandqueue.Command
	acked   []string
	pulls   int
}

func (s *fakeServer) Pull(context.Context, int) ([]commandqueue.Command, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pulls++
	out := s.pending
	s.pending = nil
	return out, nil
}

func (s *fakeServer) Ack(_ context.Context, ids []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.acked = append(s.acked, ids...)
	return nil
}

func (s *fakeServer) Claim(_ context.Context, id, _ string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.claimed = append(s.claimed, id)
	if r, ok := s.claims[id]; ok {
		return r, nil
	}
	return commandqueue.ClaimExecute, nil
}

func (s *fakeServer) Fail(_ context.Context, id string, _ int64, _ string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.failed = append(s.failed, id)
	return nil
}

type fakeExecutor struct {
	mu       sync.Mutex
	instance string
	errs     map[string]error
	ran      []string
}

func (e *fakeExecutor) InstanceID() string { return e.instance }

func (e *fakeExecutor) Run(_ context.Context, cmd *commandqueue.Command) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err, ok := e.errs[cmd.ID]; ok {
		return err
	}
	e.ran = append(e.ran, cmd.ID)
	return nil
}

func newTestQueue(t *testing.T, server *fakeServer, exec *fakeExecutor) *Queue {
	t.Helper()
	store, err := OpenStore(t.Context(), filepath.Join(t.TempDir(), "sandbox", "commands.db"))
	if err != nil {
		t.Fatalf("OpenStore: %v", err)
	}
	q := New(store, server, exec, Options{}, nil)
	t.Cleanup(q.Stop)
	return q
}

func cmd(id, conv string, seq int64, kind string) commandqueue.Command {
	return commandqueue.Command{ID: id, ConversationID: conv, Seq: seq, Kind: kind, TurnID: "t-" + conv, Payload: "{}"}
}

func TestStoreDeduplicatesAndOrdersPerConversation(t *testing.T) {
	t.Parallel()
	q := newTestQueue(t, &fakeServer{}, &fakeExecutor{instance: "inst-1"})
	ctx := t.Context()
	ids, err := q.Store(ctx, []commandqueue.Command{cmd("b2", "b", 2, commandqueue.KindSteer), cmd("a1", "a", 1, commandqueue.KindTurn), cmd("b1", "b", 1, commandqueue.KindTurn)})
	if err != nil || len(ids) != 3 {
		t.Fatalf("Store = %v, %v", ids, err)
	}
	if ids, err = q.Store(ctx, []commandqueue.Command{cmd("a1", "a", 1, commandqueue.KindTurn)}); err != nil || len(ids) != 1 {
		t.Fatalf("repeat Store = %v, %v; want the id reported as stored", ids, err)
	}
	heads, err := q.store.Heads(ctx, 10)
	if err != nil {
		t.Fatalf("Heads: %v", err)
	}
	got := []string{}
	for _, h := range heads {
		got = append(got, h.ID)
	}
	slices.Sort(got)
	if !slices.Equal(got, []string{"a1", "b1"}) {
		t.Fatalf("heads = %v, want the lowest seq of each conversation", got)
	}
}

func TestRunOnceClaimsTurnThenRunsLaterCommands(t *testing.T) {
	t.Parallel()
	server := &fakeServer{claims: map[string]string{"x1": commandqueue.ClaimCancelled}}
	exec := &fakeExecutor{instance: "inst-1"}
	q := newTestQueue(t, server, exec)
	ctx := t.Context()
	if _, err := q.Store(ctx, []commandqueue.Command{
		cmd("a1", "a", 1, commandqueue.KindTurn), cmd("a2", "a", 2, commandqueue.KindSteer),
		cmd("x1", "x", 1, commandqueue.KindTurn), cmd("x2", "x", 2, commandqueue.KindClose),
	}); err != nil {
		t.Fatalf("Store: %v", err)
	}
	q.RunOnce(ctx)
	if !slices.Equal(server.claimed, []string{"a1", "x1"}) && !slices.Equal(server.claimed, []string{"x1", "a1"}) {
		t.Fatalf("claimed = %v, want only the turn commands", server.claimed)
	}
	if exec.ran[slices.Index(exec.ran, "a1")+1] != "a2" || slices.Contains(exec.ran, "x1") || !slices.Contains(exec.ran, "x2") {
		t.Fatalf("ran = %v, want a1 before a2, cancelled x1 dropped, x2 run", exec.ran)
	}
	if n, err := q.store.QueuedCount(ctx); err != nil || n != 0 {
		t.Fatalf("queued = %d, %v", n, err)
	}
}

func TestRunOnceWaitsForExecutorWithoutBlockingOtherConversations(t *testing.T) {
	t.Parallel()
	exec := &fakeExecutor{instance: "inst-1", errs: map[string]error{"a1": commandqueue.ErrExecutorUnavailable}}
	q := newTestQueue(t, &fakeServer{}, exec)
	ctx := t.Context()
	if _, err := q.Store(ctx, []commandqueue.Command{
		cmd("a1", "a", 1, commandqueue.KindSteer), cmd("a2", "a", 2, commandqueue.KindInterrupt), cmd("b1", "b", 1, commandqueue.KindSteer),
	}); err != nil {
		t.Fatalf("Store: %v", err)
	}
	q.RunOnce(ctx)
	if !slices.Equal(exec.ran, []string{"b1"}) {
		t.Fatalf("ran = %v, want only b1 while a1 waits", exec.ran)
	}
	if n, err := q.store.QueuedCount(ctx); err != nil || n != 2 {
		t.Fatalf("queued = %d, %v; want a1 and a2 kept", n, err)
	}
}

func TestRunOnceReportsRejectedTurn(t *testing.T) {
	t.Parallel()
	server := &fakeServer{}
	exec := &fakeExecutor{instance: "inst-1", errs: map[string]error{"a1": &commandqueue.RejectedError{Code: 217002, Msg: "bad model"}}}
	q := newTestQueue(t, server, exec)
	if _, err := q.Store(t.Context(), []commandqueue.Command{cmd("a1", "a", 1, commandqueue.KindTurn)}); err != nil {
		t.Fatalf("Store: %v", err)
	}
	q.RunOnce(t.Context())
	if !slices.Equal(server.failed, []string{"a1"}) {
		t.Fatalf("failed = %v, want the rejected turn reported", server.failed)
	}
}

func TestDrainingStopsClaimingTurnsOnly(t *testing.T) {
	t.Parallel()
	server := &fakeServer{}
	exec := &fakeExecutor{instance: "inst-1"}
	q := newTestQueue(t, server, exec)
	q.SetDraining(true)
	if _, err := q.Store(t.Context(), []commandqueue.Command{cmd("a1", "a", 1, commandqueue.KindTurn), cmd("b1", "b", 1, commandqueue.KindClose)}); err != nil {
		t.Fatalf("Store: %v", err)
	}
	q.RunOnce(t.Context())
	if len(server.claimed) != 0 || !slices.Equal(exec.ran, []string{"b1"}) {
		t.Fatalf("claimed = %v ran = %v, want no claim and the close run", server.claimed, exec.ran)
	}
}

func TestPullStoresAndAcks(t *testing.T) {
	t.Parallel()
	server := &fakeServer{pending: []commandqueue.Command{cmd("a1", "a", 1, commandqueue.KindTurn)}}
	q := newTestQueue(t, server, &fakeExecutor{})
	q.pullOnce(t.Context())
	if !slices.Equal(server.acked, []string{"a1"}) {
		t.Fatalf("acked = %v", server.acked)
	}
	if n, err := q.store.QueuedCount(t.Context()); err != nil || n != 1 {
		t.Fatalf("queued = %d, %v", n, err)
	}
}

func TestStartWaitsForRegistration(t *testing.T) {
	t.Parallel()
	synctest.Test(t, func(t *testing.T) {
		server := &fakeServer{pending: []commandqueue.Command{cmd("a1", "a", 1, commandqueue.KindTurn)}}
		exec := &fakeExecutor{instance: "i1"}
		q := newTestQueue(t, server, exec)
		q.Start(t.Context())
		synctest.Wait()
		if server.pulls != 0 {
			t.Fatalf("pulled %d times before MarkRegistered", server.pulls)
		}
		q.MarkRegistered()
		synctest.Wait()
		if !slices.Equal(exec.ran, []string{"a1"}) {
			t.Fatalf("ran = %v after MarkRegistered, want [a1]", exec.ran)
		}
	})
}

func TestDeliverCommandsHandlerStoresAndReportsIDs(t *testing.T) {
	t.Parallel()
	q := newTestQueue(t, &fakeServer{}, &fakeExecutor{})
	route := q.Route()
	mux := http.NewServeMux()
	mux.Handle(route.Pattern, route.Handler)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	// The server calls with Connect ProtoJSON, as sandboxapi does.
	client := agentsandboxv1connect.NewAgentCommandServiceClient(srv.Client(), srv.URL, connect.WithProtoJSON())
	res, err := client.DeliverCommands(t.Context(), connect.NewRequest(&agentsandboxv1.DeliverCommandsRequest{
		Commands: []*agentsandboxv1.Command{{Id: "a1", ConversationId: "a", Seq: 1, Kind: commandqueue.KindTurn, Payload: "{}"}},
	}))
	if err != nil {
		t.Fatalf("DeliverCommands: %v", err)
	}
	if res.Msg.GetCode() != 0 || !slices.Equal(res.Msg.GetData().GetStoredIds(), []string{"a1"}) {
		t.Fatalf("response = %v", res.Msg)
	}
}

func TestServerClientPullDecodesProtoJSONInt64(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/commands/pull" || r.Header.Get("Authorization") != "Bearer tok" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if _, err := w.Write([]byte(`{"code":0,"msg":"ok","data":{"commands":[{"id":"a1","conversation_id":"a","seq":"7","kind":"turn","turn_id":"t","native_session_id":"ns","payload":"{}"}]}}`)); err != nil {
			t.Errorf("write response: %v", err)
		}
	}))
	t.Cleanup(srv.Close)
	cmds, err := NewServerClient(srv.Client(), srv.URL, "tok").Pull(t.Context(), 10)
	if err != nil || len(cmds) != 1 || cmds[0].Seq != 7 || cmds[0].NativeSessionID != "ns" {
		t.Fatalf("Pull = %+v, %v", cmds, err)
	}
}

type recordingExecutor struct {
	executorv1connect.UnimplementedExecutorServiceHandler
	mu    sync.Mutex
	calls []string
	auth  string
	send  *executorv1.SendRequest
}

func (r *recordingExecutor) Open(_ context.Context, req *connect.Request[executorv1.OpenRequest]) (*connect.Response[executorv1.OpenResponse], error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.auth = req.Header().Get("Authorization")
	r.calls = append(r.calls, "open:"+req.Msg.GetNativeSessionId()+":"+req.Msg.GetConversationId())
	return connect.NewResponse(&executorv1.OpenResponse{}), nil
}

func (r *recordingExecutor) Send(_ context.Context, req *connect.Request[executorv1.SendRequest]) (*connect.Response[executorv1.SendResponse], error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.calls = append(r.calls, "send:"+req.Msg.GetNativeSessionId())
	r.send = req.Msg
	return connect.NewResponse(&executorv1.SendResponse{}), nil
}

func (r *recordingExecutor) Interrupt(context.Context, *connect.Request[executorv1.InterruptRequest]) (*connect.Response[executorv1.InterruptResponse], error) {
	return connect.NewResponse(&executorv1.InterruptResponse{Code: 217003, Msg: "no running turn"}), nil
}

type staticInstance struct{ inst *daemonprocess.Instance }

func (s staticInstance) Current() *daemonprocess.Instance { return s.inst }

func TestExecutorRunsTurnAndMapsRejections(t *testing.T) {
	t.Parallel()
	rec := &recordingExecutor{}
	path, handler := executorv1connect.NewExecutorServiceHandler(rec)
	mux := http.NewServeMux()
	mux.Handle(path, handler)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	exec := NewExecutor(staticInstance{&daemonprocess.Instance{InstanceID: "inst-1", BaseURL: srv.URL, HTTPClient: srv.Client(), Token: "exec-tok"}})

	payload, err := json.Marshal(map[string]any{
		"open": map[string]any{"conversation_id": "c-1", "spec": map[string]any{"provider": "claude"}},
		"send": map[string]any{"turn_id": "t-1", "input": map[string]any{"text": "hi", "compact": true}},
	})
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}
	turn := &commandqueue.Command{ID: "a1", Kind: commandqueue.KindTurn, NativeSessionID: "ns-1", Payload: string(payload)}
	if err := exec.Run(t.Context(), turn); err != nil {
		t.Fatalf("Run turn: %v", err)
	}
	if !slices.Equal(rec.calls, []string{"open:ns-1:c-1", "send:ns-1"}) || rec.auth != "Bearer exec-tok" {
		t.Fatalf("calls = %v auth = %q", rec.calls, rec.auth)
	}
	if rec.send.GetTurnId() != "t-1" || !rec.send.GetInput().GetCompact() {
		t.Fatalf("send = %v", rec.send)
	}

	err = exec.Run(t.Context(), &commandqueue.Command{ID: "a2", Kind: commandqueue.KindInterrupt, NativeSessionID: "ns-1", Payload: `{"turn_id":"t-1"}`})
	if rejected, ok := errors.AsType[*commandqueue.RejectedError](err); !ok || rejected.Code != 217003 {
		t.Fatalf("interrupt err = %v, want RejectedError 217003", err)
	}

	srv.Close()
	ctx, cancel := context.WithTimeout(t.Context(), 2*time.Second)
	defer cancel()
	if err := exec.Run(ctx, turn); !errors.Is(err, commandqueue.ErrExecutorUnavailable) {
		t.Fatalf("err after executor stopped = %v, want ErrExecutorUnavailable", err)
	}
}
