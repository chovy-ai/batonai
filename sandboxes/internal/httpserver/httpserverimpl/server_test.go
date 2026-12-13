package httpserverimpl_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

type stubController struct {
	ready     atomic.Bool
	drained   atomic.Bool
	shutdown  atomic.Bool
	sandboxID string
}

func (c *stubController) GetStatus() (sandboxID, kind, version string, status runtime.Status) {
	st := runtime.StatusStarting
	if c.ready.Load() {
		st = runtime.StatusRunning
	}
	return c.sandboxID, "agent", "test-v1", runtime.Status{Status: st}
}

func (c *stubController) Drain(_ context.Context) error {
	c.drained.Store(true)
	return nil
}

func (c *stubController) Shutdown(_ context.Context) error {
	c.shutdown.Store(true)
	return nil
}

func (c *stubController) IsReady() bool { return c.ready.Load() }

func TestServerAuthAndReadyGating(t *testing.T) {
	t.Parallel()

	ctrl := &stubController{sandboxID: "sbx-42"}
	kindRoute := runtime.Route{
		Pattern:      "/agent/v1/daemon/",
		RequireReady: true,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
			if _, err := w.Write([]byte(`{"ok":true}`)); err != nil {
				t.Errorf("write response: %v", err)
			}
		}),
	}
	srv := httpserverimpl.New("127.0.0.1:0", "secret-control-key", ctrl, []runtime.Route{kindRoute}, nil)
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)

	// Missing or wrong control key must return HTTP 401 with empty body (§9.11.10).
	assertUnauthorizedEmpty(t, ts, "")
	assertUnauthorizedEmpty(t, ts, "Bearer wrong-key")
	assertUnauthorizedEmpty(t, ts, "Basic abc")

	// Before kind is ready, kind route returns sandbox_not_ready (400001).
	assertNotReadyEnvelope(t, ts)

	// Mark ready and verify GetStatus, Drain, Shutdown, and kind route pass through.
	ctrl.ready.Store(true)
	assertControlRPCs(t, ts, ctrl)
}

func assertUnauthorizedEmpty(t *testing.T, ts *httptest.Server, auth string) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/batonai.sandbox.v1.SandboxService/GetStatus", nil)
	if err != nil {
		t.Fatal(err)
	}
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	res, err := ts.Client().Do(req)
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
	if res.StatusCode != http.StatusUnauthorized || len(body) != 0 {
		t.Fatalf("auth=%q: status=%d body=%q, want 401 empty", auth, res.StatusCode, string(body))
	}
}

func assertNotReadyEnvelope(t *testing.T, ts *httptest.Server) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/agent/v1/daemon/batonai.daemon.v1.DaemonService/GetInfo", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer secret-control-key")
	req.Header.Set(envelope.TraceHeader, "trace-abc")
	res, err := ts.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	var env struct {
		Code    int32  `json:"code"`
		Msg     string `json:"msg"`
		TraceID string `json:"trace_id"`
	}
	if err := json.NewDecoder(res.Body).Decode(&env); err != nil {
		t.Fatal(err)
	}
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	if env.Code != runtime.ErrNotReady.Code() || env.TraceID != "trace-abc" {
		t.Fatalf("got envelope %+v, want code=%d trace_id=trace-abc", env, runtime.ErrNotReady.Code())
	}
}

func assertControlRPCs(t *testing.T, ts *httptest.Server, ctrl *stubController) {
	t.Helper()
	client := sandboxv1connect.NewSandboxServiceClient(ts.Client(), ts.URL, connect.WithProtoJSON())
	getReq := connect.NewRequest(&sandboxv1.GetStatusRequest{})
	getReq.Header().Set("Authorization", "Bearer secret-control-key")
	getRes, err := client.GetStatus(t.Context(), getReq)
	if err != nil {
		t.Fatal(err)
	}
	if getRes.Msg.GetCode() != 0 || getRes.Msg.GetData().GetSandboxId() != "sbx-42" || getRes.Msg.GetData().GetStatus().GetStatus() != runtime.StatusRunning {
		t.Fatalf("unexpected GetStatus response: %+v", getRes.Msg)
	}

	drainReq := connect.NewRequest(&sandboxv1.DrainRequest{})
	drainReq.Header().Set("Authorization", "Bearer secret-control-key")
	if _, err := client.Drain(t.Context(), drainReq); err != nil {
		t.Fatal(err)
	}
	if !ctrl.drained.Load() {
		t.Fatal("Drain did not reach controller")
	}

	shutReq := connect.NewRequest(&sandboxv1.ShutdownRequest{})
	shutReq.Header().Set("Authorization", "Bearer secret-control-key")
	if _, err := client.Shutdown(t.Context(), shutReq); err != nil {
		t.Fatal(err)
	}
	if !ctrl.shutdown.Load() {
		t.Fatal("Shutdown did not reach controller")
	}
}
