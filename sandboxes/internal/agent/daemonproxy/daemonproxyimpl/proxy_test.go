package daemonproxyimpl_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy/daemonproxyimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

type staticProvider struct {
	mu   sync.RWMutex
	inst *daemonprocess.Instance
}

func (p *staticProvider) Current() *daemonprocess.Instance {
	p.mu.RLock()
	defer p.mu.RUnlock()
	return p.inst
}

func TestProxyRoutingDrainAndAuthSwap(t *testing.T) {
	t.Parallel()

	var (
		mu         sync.Mutex
		gotAuth    string
		gotOrigin  string
		gotTraceID string
		gotPath    string
	)
	mockDaemon := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		gotAuth = r.Header.Get("Authorization")
		gotOrigin = r.Header.Get("Origin")
		gotTraceID = r.Header.Get(envelope.TraceHeader)
		gotPath = r.URL.Path
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set(envelope.TraceHeader, r.Header.Get(envelope.TraceHeader))
		if _, err := w.Write([]byte(`{"code":0,"msg":"ok","data":{"ok":true}}`)); err != nil {
			t.Errorf("write mock daemon response: %v", err)
		}
	}))
	t.Cleanup(mockDaemon.Close)

	provider := &staticProvider{
		inst: &daemonprocess.Instance{
			BaseURL:    mockDaemon.URL,
			Token:      "daemon-secret-token",
			Origin:     daemonprocess.DefaultOrigin,
			HTTPClient: mockDaemon.Client(),
		},
	}
	proxy := daemonproxyimpl.New(provider, nil, nil)
	ts := httptest.NewServer(proxy)
	t.Cleanup(ts.Close)

	// Allowed Connect procedure swaps control key for daemon Bearer token and forwards X-Trace-Id.
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/agent/v1/daemon/batonai.daemon.v1.DaemonService/GetInfo", strings.NewReader(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer sandbox-control-key")
	req.Header.Set("Origin", "https://evil.example")
	req.Header.Set(envelope.TraceHeader, "trace-123")
	res, err := ts.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != http.StatusOK || res.Header.Get(envelope.TraceHeader) != "trace-123" {
		t.Fatalf("unexpected proxy response: status=%d trace=%q", res.StatusCode, res.Header.Get(envelope.TraceHeader))
	}
	mu.Lock()
	if gotAuth != "Bearer daemon-secret-token" || gotOrigin != "" || gotTraceID != "trace-123" || gotPath != "/batonai.daemon.v1.DaemonService/GetInfo" {
		t.Fatalf("unexpected forwarded request: auth=%q origin=%q trace=%q path=%q", gotAuth, gotOrigin, gotTraceID, gotPath)
	}
	mu.Unlock()

	// Disallowed routes (lab, reflection, internal ToolService) must be rejected with 403 (§9.11.10).
	assertBlockedRoutes(t, ts)

	// Drain rejects turn-creating RPCs with sandbox_draining (400002), while allowing GetInfo.
	proxy.SetDraining(true)
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon/batonai.daemon.v1.AgentConversationService/Submit"); code != runtime.ErrDraining.Code() {
		t.Fatalf("Submit while draining code=%d, want %d", code, runtime.ErrDraining.Code())
	}
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon/batonai.daemon.v1.DaemonService/GetInfo"); code != 0 {
		t.Fatalf("GetInfo while draining code=%d, want 0", code)
	}

	// When daemon is unavailable, proxy returns daemon_unavailable (401001).
	proxy.SetDraining(false)
	provider.mu.Lock()
	provider.inst = nil
	provider.mu.Unlock()
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon/batonai.daemon.v1.DaemonService/GetInfo"); code != agent.ErrDaemonUnavailable.Code() {
		t.Fatalf("GetInfo without daemon code=%d, want %d", code, agent.ErrDaemonUnavailable.Code())
	}
}

func assertBlockedRoutes(t *testing.T, ts *httptest.Server) {
	t.Helper()
	for _, blocked := range []string{
		"/agent/v1/daemon/batonai.lab.v1.LabService/Inspect",
		"/agent/v1/daemon/grpc.reflection.v1.ServerReflection/ServerReflectionInfo",
		"/agent/v1/daemon/batonai.daemon.v1.MemoryToolService/MarkMemory",
		"/agent/v1/daemon/batonai.daemon.v1.DelegationToolService/CreateDelegation",
	} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+blocked, nil)
		if err != nil {
			t.Fatal(err)
		}
		res, err := ts.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if err := res.Body.Close(); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != http.StatusForbidden {
			t.Fatalf("route %s: status=%d, want 403", blocked, res.StatusCode)
		}
	}
}

type fakeNativeReporter struct {
	received chan *daemonv1.NativeRequest
	sandbox  chan string
}

func (r *fakeNativeReporter) ReportNativeRequest(_ context.Context, sandboxID string, req *daemonv1.NativeRequest) error {
	r.sandbox <- sandboxID
	r.received <- req
	return nil
}

func TestNativeBridgeForwardsAndReplies(t *testing.T) {
	t.Parallel()

	resultCh := make(chan *daemonv1.NativeResult, 1)
	ackCh := make(chan uint64, 1)

	mockDaemon := startMockMainStreamDaemon(t, resultCh, ackCh)
	transport, ok := mockDaemon.Client().Transport.(*http.Transport)
	if !ok {
		t.Fatal("expected *http.Transport on mock daemon client")
	}

	provider := &staticProvider{
		inst: &daemonprocess.Instance{
			PID:       1234,
			WSURL:     "wss" + strings.TrimPrefix(mockDaemon.URL, "https") + "/stream",
			Token:     "main-tok",
			TLSConfig: transport.TLSClientConfig,
		},
	}
	reporter := &fakeNativeReporter{
		received: make(chan *daemonv1.NativeRequest, 1),
		sandbox:  make(chan string, 1),
	}
	bridge := daemonproxyimpl.NewNativeBridge(provider, reporter, func() string { return "sbx-99" }, nil)
	bridge.Start(t.Context())
	t.Cleanup(bridge.Stop)

	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()

	sbxID := recvOrTimeout(t, reporter.sandbox, timer, "ReportNativeRequest")
	if sbxID != "sbx-99" {
		t.Fatalf("sandbox_id = %q, want sbx-99", sbxID)
	}
	gotReq := <-reporter.received
	if gotReq.GetRequestId() != "notif-1" || gotReq.GetShowNotification().GetTitle() != "Turn Done" {
		t.Fatalf("unexpected forwarded native request: %+v", gotReq)
	}
	res := recvOrTimeout(t, resultCh, timer, "NativeResult")
	if res.GetRequestId() != "notif-1" || !res.GetSuccess() {
		t.Fatalf("unexpected NativeResult: %+v", res)
	}
	if seq := recvOrTimeout(t, ackCh, timer, "Ack"); seq != 7 {
		t.Fatalf("ack seq = %d, want 7", seq)
	}
}

func startMockMainStreamDaemon(t *testing.T, resultCh chan<- *daemonv1.NativeResult, ackCh chan<- uint64) *httptest.Server {
	t.Helper()
	upgrader := websocket.Upgrader{
		Subprotocols: []string{"batonai.v1.proto"},
		CheckOrigin:  func(*http.Request) bool { return true },
	}
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Origin") != "" || r.Header.Get("Authorization") != "Bearer main-tok" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer func() {
			if closeErr := conn.Close(); closeErr != nil {
				return
			}
		}()
		serveMockMainStream(t, conn, resultCh, ackCh)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func serveMockMainStream(t *testing.T, conn *websocket.Conn, resultCh chan<- *daemonv1.NativeResult, ackCh chan<- uint64) {
	t.Helper()
	_, raw, err := conn.ReadMessage()
	if err != nil {
		return
	}
	var resumeFrame daemonv1.ClientFrame
	if err := proto.Unmarshal(raw, &resumeFrame); err != nil || resumeFrame.GetResume() == nil {
		t.Errorf("expected Resume frame, got %v (err=%v)", &resumeFrame, err)
		return
	}
	out, err := proto.Marshal(&daemonv1.ServerFrame{
		Seq: 7,
		Kind: &daemonv1.ServerFrame_NativeRequest{
			NativeRequest: &daemonv1.NativeRequest{
				RequestId: "notif-1",
				Operation: &daemonv1.NativeRequest_ShowNotification{
					ShowNotification: &daemonv1.ShowNotification{Title: "Turn Done", Body: "Finished build", Destination: "conv-1"},
				},
			},
		},
	})
	if err != nil || conn.WriteMessage(websocket.BinaryMessage, out) != nil {
		return
	}
	for range 2 {
		_, data, readErr := conn.ReadMessage()
		if readErr != nil {
			return
		}
		var cf daemonv1.ClientFrame
		if proto.Unmarshal(data, &cf) != nil {
			return
		}
		if nr := cf.GetNativeResult(); nr != nil {
			resultCh <- nr
		}
		if ack := cf.GetAck(); ack != nil {
			ackCh <- ack.GetSeq()
		}
	}
}

func recvOrTimeout[T any](t *testing.T, ch <-chan T, timer *time.Timer, label string) T {
	t.Helper()
	select {
	case v := <-ch:
		return v
	case <-timer.C:
		t.Fatalf("timed out waiting for %s", label)
		var zero T
		return zero
	}
}

func postEnvelopeCode(t *testing.T, client *http.Client, targetURL string) int32 {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, targetURL, strings.NewReader(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, readErr := io.ReadAll(res.Body)
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	if readErr != nil {
		t.Fatal(readErr)
	}
	var env struct {
		Code int32 `json:"code"`
	}
	if err := json.Unmarshal(body, &env); err != nil {
		t.Fatalf("decode envelope %q: %v", string(body), err)
	}
	return env.Code
}
