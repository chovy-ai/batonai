package daemonproxyimpl_test

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy/daemonproxyimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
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
	mockExecutor := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		gotAuth = r.Header.Get("Authorization")
		gotOrigin = r.Header.Get("Origin")
		gotTraceID = r.Header.Get(envelope.TraceHeader)
		gotPath = r.URL.Path
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set(envelope.TraceHeader, r.Header.Get(envelope.TraceHeader))
		if _, err := w.Write([]byte(`{"code":0,"msg":"ok","data":{"ok":true}}`)); err != nil {
			t.Errorf("write mock executor response: %v", err)
		}
	}))
	t.Cleanup(mockExecutor.Close)

	provider := &staticProvider{
		inst: &daemonprocess.Instance{
			BaseURL:    mockExecutor.URL,
			Token:      "executor-secret-token",
			HTTPClient: mockExecutor.Client(),
		},
	}
	proxy := daemonproxyimpl.New(provider, nil, nil)
	ts := httptest.NewServer(proxy)
	t.Cleanup(ts.Close)

	// Allowed Connect procedure swaps control key for the executor Bearer token and forwards X-Trace-Id.
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/agent/v1/daemon"+readProcedure, strings.NewReader(`{}`))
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
	if gotAuth != "Bearer executor-secret-token" || gotOrigin != "" || gotTraceID != "trace-123" || gotPath != readProcedure {
		t.Fatalf("unexpected forwarded request: auth=%q origin=%q trace=%q path=%q", gotAuth, gotOrigin, gotTraceID, gotPath)
	}
	mu.Unlock()

	// Local-only and diagnostic routes are rejected with 403; anything outside the executor is 404 (§9.11.10).
	assertRouteStatus(t, ts, http.StatusForbidden,
		"/agent/v1/daemon/batonai.lab.v1.LabService/Inspect",
		"/agent/v1/daemon/grpc.reflection.v1.ServerReflection/ServerReflectionInfo",
		"/agent/v1/daemon/batonai.executor.v1.ExecutorService/GetStatus",
		"/agent/v1/daemon/batonai.executor.v1.ExecutorService/StreamEvents",
		"/agent/v1/daemon/batonai.executor.v1.ExecutorService/AckEvents",
	)
	assertRouteStatus(t, ts, http.StatusNotFound,
		"/agent/v1/daemon/batonai.daemon.v1.DaemonService/GetInfo",
		"/agent/v1/daemon/stream",
		"/agent/v1/daemon/files/a.txt",
	)

	// Drain rejects turn-creating RPCs with sandbox_draining (400002), while allowing reads.
	proxy.SetDraining(true)
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon/batonai.executor.v1.ExecutorService/Send"); code != runtime.ErrDraining.Code() {
		t.Fatalf("Send while draining code=%d, want %d", code, runtime.ErrDraining.Code())
	}
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon"+readProcedure); code != 0 {
		t.Fatalf("read while draining code=%d, want 0", code)
	}

	// When the executor is unavailable, proxy returns daemon_unavailable (401001).
	proxy.SetDraining(false)
	provider.mu.Lock()
	provider.inst = nil
	provider.mu.Unlock()
	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon"+readProcedure); code != agent.ErrDaemonUnavailable.Code() {
		t.Fatalf("read without executor code=%d, want %d", code, agent.ErrDaemonUnavailable.Code())
	}
}

// readProcedure is an externally allowed executor query.
const readProcedure = "/batonai.executor.v1.ProviderAuthService/GetAuthStatus"

func assertRouteStatus(t *testing.T, ts *httptest.Server, want int, paths ...string) {
	t.Helper()
	for _, blocked := range paths {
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
		if res.StatusCode != want {
			t.Fatalf("route %s: status=%d, want %d", blocked, res.StatusCode, want)
		}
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

// TestProxyRefusesOversizedResponse treats the executor's response as external input: one larger
// than the limit is not forwarded, whether or not it declares its length.
func TestProxyRefusesOversizedResponse(t *testing.T) {
	t.Parallel()
	body := strings.Repeat("x", 5<<20)
	mockExecutor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("chunked") == "" {
			w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		}
		w.Header().Set("Content-Type", "application/json")
		if _, err := io.WriteString(w, body); err != nil {
			t.Logf("write oversized response: %v", err)
		}
	}))
	t.Cleanup(mockExecutor.Close)
	proxy := daemonproxyimpl.New(&staticProvider{inst: &daemonprocess.Instance{
		BaseURL: mockExecutor.URL, Token: "executor-secret-token", HTTPClient: mockExecutor.Client(),
	}}, nil, nil)
	ts := httptest.NewServer(proxy)
	t.Cleanup(ts.Close)

	if code := postEnvelopeCode(t, ts.Client(), ts.URL+"/agent/v1/daemon"+readProcedure); code != agent.ErrDaemonUnavailable.Code() {
		t.Fatalf("declared oversized response code=%d, want %d", code, agent.ErrDaemonUnavailable.Code())
	}

	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, ts.URL+"/agent/v1/daemon"+readProcedure+"?chunked=1", strings.NewReader(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	res, err := ts.Client().Do(req)
	if err == nil {
		_, err = io.Copy(io.Discard, res.Body)
		if closeErr := res.Body.Close(); err == nil {
			err = closeErr
		}
	}
	if err == nil {
		t.Fatal("undeclared oversized response was forwarded whole")
	}
}
