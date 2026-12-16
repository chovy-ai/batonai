package sessionsyncimpl

import (
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/sessionsync"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
)

type stubExecutor struct {
	executorv1connect.UnimplementedExecutorServiceHandler

	batches chan *executorv1.StreamEventsResponse
	acked   chan *executorv1.AckEventsRequest
}

func (s *stubExecutor) GetStatus(_ context.Context, _ *connect.Request[executorv1.GetStatusRequest]) (*connect.Response[executorv1.GetStatusResponse], error) {
	return connect.NewResponse(&executorv1.GetStatusResponse{
		Code: 0,
		Msg:  "ok",
		Data: &executorv1.GetStatusData{
			Instance: &executorv1.ExecutorInstance{
				InstanceId: "inst-1",
				StartedAt:  timestamppb.Now(),
			},
			RunningTurns:  1,
			UnackedEvents: 2,
			HeldSessions:  []*executorv1.SessionFloor{{ConversationId: "conv-1", FirstHeldSeq: 1}},
		},
	}), nil
}

func (s *stubExecutor) StreamEvents(ctx context.Context, _ *connect.Request[executorv1.StreamEventsRequest], stream *connect.ServerStream[executorv1.StreamEventsResponse]) error {
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case batch := <-s.batches:
			if err := stream.Send(batch); err != nil {
				return err
			}
		}
	}
}

func (s *stubExecutor) AckEvents(_ context.Context, req *connect.Request[executorv1.AckEventsRequest]) (*connect.Response[executorv1.AckEventsResponse], error) {
	s.acked <- req.Msg
	return connect.NewResponse(&executorv1.AckEventsResponse{Code: 0, Msg: "ok"}), nil
}

type staticProvider struct{ inst *daemonprocess.Instance }

func (p staticProvider) Current() *daemonprocess.Instance { return p.inst }

type mockGatewayState struct {
	mu     sync.Mutex
	hello  *executorv1.Hello
	events *executorv1.Events
}

func startMockGateway(t *testing.T, state *mockGatewayState) *httptest.Server {
	t.Helper()
	upgrader := websocket.Upgrader{}
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer sb-tok" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer func() {
			if closeErr := conn.Close(); closeErr != nil {
				t.Logf("close ws: %v", closeErr)
			}
		}()
		serveMockGatewayConn(t, conn, state)
	}))
}

func serveMockGatewayConn(t *testing.T, conn *websocket.Conn, state *mockGatewayState) {
	t.Helper()
	for {
		_, raw, readErr := conn.ReadMessage()
		if readErr != nil {
			return
		}
		var frame executorv1.ReportFrame
		if err := proto.Unmarshal(raw, &frame); err != nil {
			return
		}
		reply := buildMockGatewayReply(state, &frame)
		if reply == nil {
			continue
		}
		out, err := proto.Marshal(reply)
		if err != nil {
			t.Errorf("marshal reply: %v", err)
			return
		}
		if err := conn.WriteMessage(websocket.BinaryMessage, out); err != nil {
			return
		}
	}
}

func buildMockGatewayReply(state *mockGatewayState, frame *executorv1.ReportFrame) *executorv1.ReportReply {
	if h := frame.GetHello(); h != nil {
		state.mu.Lock()
		state.hello = h
		state.mu.Unlock()
		return &executorv1.ReportReply{
			Body: &executorv1.ReportReply_Resume{
				Resume: &executorv1.Resume{
					Sessions: []*executorv1.SessionCursor{{ConversationId: "conv-1", AckedSeq: 0}},
				},
			},
		}
	}
	if evs := frame.GetEvents(); evs != nil {
		state.mu.Lock()
		state.events = evs
		state.mu.Unlock()
		return &executorv1.ReportReply{
			Body: &executorv1.ReportReply_Ack{
				Ack: &executorv1.Ack{
					Sessions: []*executorv1.SessionCursor{{ConversationId: "conv-1", AckedSeq: 1}},
				},
			},
		}
	}
	return nil
}

func TestSyncerHelloStreamAndAck(t *testing.T) {
	t.Parallel()
	execStub := &stubExecutor{
		batches: make(chan *executorv1.StreamEventsResponse, 4),
		acked:   make(chan *executorv1.AckEventsRequest, 4),
	}
	mux := http.NewServeMux()
	path, handler := executorv1connect.NewExecutorServiceHandler(execStub)
	mux.Handle(path, handler)
	execSrv := httptest.NewServer(mux)
	defer execSrv.Close()

	state := &mockGatewayState{}
	gwSrv := startMockGateway(t, state)
	defer gwSrv.Close()

	statusCh := make(chan sessionsync.ExecutorStatus, 4)
	rep := New(staticProvider{inst: &daemonprocess.Instance{
		PID:        100,
		InstanceID: "inst-1",
		StartedAt:  time.Now().UTC(),
		BaseURL:    execSrv.URL,
		Token:      "exec-tok",
		HTTPClient: execSrv.Client(),
	}}, gwSrv.URL, "sb-tok", Options{
		Heartbeat:  5 * time.Second,
		StatusPoll: 5 * time.Second,
		OnStatusFunc: func(st sessionsync.ExecutorStatus) {
			statusCh <- st
		},
	}, slog.New(slog.DiscardHandler))

	rep.Start(t.Context())
	defer rep.Stop()

	resumeAck := <-execStub.acked
	if !resumeAck.GetIsResume() {
		t.Fatalf("first ack should be Resume, got %+v", resumeAck)
	}

	execStub.batches <- &executorv1.StreamEventsResponse{
		InstanceId: "inst-1",
		Sessions: []*executorv1.SessionEvents{{
			ConversationId: "conv-1",
			FirstSeq:       1,
			Events:         []*executorv1.ExecutionEvent{{NativeSessionId: "n1", TurnId: "t1", Type: "turn.started", PayloadJson: "{}"}},
		}},
	}
	batchAck := <-execStub.acked
	if batchAck.GetIsResume() || len(batchAck.GetSessions()) != 1 || batchAck.GetSessions()[0].GetAckedSeq() != 1 {
		t.Fatalf("unexpected batch ack: %+v", batchAck)
	}

	state.mu.Lock()
	defer state.mu.Unlock()
	if state.hello == nil || state.hello.GetInstanceId() != "inst-1" {
		t.Fatalf("unexpected hello: %+v", state.hello)
	}
	if state.events == nil || len(state.events.GetSessions()) != 1 {
		t.Fatalf("unexpected events: %+v", state.events)
	}
	st := <-statusCh
	if st.RunningTurns != 1 || st.UnackedEvents != 2 {
		t.Fatalf("unexpected status: %+v", st)
	}
}

// TestSyncerDropsInvalidEvents ends the uplink session instead of forwarding a batch from another
// instance: the executor runs as the agent user, so its output is external input.
func TestSyncerDropsInvalidEvents(t *testing.T) {
	t.Parallel()
	execStub := &stubExecutor{
		batches: make(chan *executorv1.StreamEventsResponse, 4),
		acked:   make(chan *executorv1.AckEventsRequest, 4),
	}
	mux := http.NewServeMux()
	path, handler := executorv1connect.NewExecutorServiceHandler(execStub)
	mux.Handle(path, handler)
	execSrv := httptest.NewServer(mux)
	defer execSrv.Close()

	state := &mockGatewayState{}
	gwSrv := startMockGateway(t, state)
	defer gwSrv.Close()

	rep := New(staticProvider{inst: &daemonprocess.Instance{
		PID:        100,
		InstanceID: "inst-1",
		StartedAt:  time.Now().UTC(),
		BaseURL:    execSrv.URL,
		Token:      "exec-tok",
		HTTPClient: execSrv.Client(),
	}}, gwSrv.URL, "sb-tok", Options{Heartbeat: 5 * time.Second, StatusPoll: 5 * time.Second}, slog.New(slog.DiscardHandler))
	rep.Start(t.Context())
	defer rep.Stop()

	if resume := <-execStub.acked; !resume.GetIsResume() {
		t.Fatalf("first ack should be Resume, got %+v", resume)
	}
	execStub.batches <- &executorv1.StreamEventsResponse{
		InstanceId: "inst-forged",
		Sessions: []*executorv1.SessionEvents{{
			ConversationId: "conv-1",
			FirstSeq:       1,
			Events:         []*executorv1.ExecutionEvent{{Type: "turn.started", PayloadJson: "{}"}},
		}},
	}
	// The session ends and reconnects with a new Hello, whose Resume reaches the executor again.
	select {
	case ack := <-execStub.acked:
		if !ack.GetIsResume() {
			t.Fatalf("invalid batch was acknowledged: %+v", ack)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("uplink did not reconnect after an invalid batch")
	}
	state.mu.Lock()
	defer state.mu.Unlock()
	if state.events != nil {
		t.Fatalf("invalid batch was forwarded: %+v", state.events)
	}
}
