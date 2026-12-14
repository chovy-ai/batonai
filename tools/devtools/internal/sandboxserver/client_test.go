package sandboxserver_test

import (
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/gorilla/websocket"

	"github.com/chovy-ai/batonai/devtools/internal/sandboxserver"
)

type capturedAuthHeaders struct {
	mu         sync.Mutex
	rpcAuth    string
	rpcEdgeKey string
	wsAuth     string
	wsEdgeKey  string
}

func newHeaderCaptureServer(t *testing.T) (*httptest.Server, *capturedAuthHeaders) {
	t.Helper()
	got := &capturedAuthHeaders{}
	upgrader := websocket.Upgrader{Subprotocols: []string{"batonai.v1.json"}}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/agent/v1/daemon/stream" {
			got.mu.Lock()
			got.wsAuth = r.Header.Get("Authorization")
			got.wsEdgeKey = r.Header.Get(sandboxserver.Agent37KeyHeader)
			got.mu.Unlock()
			conn, err := upgrader.Upgrade(w, r, nil)
			if err != nil {
				return
			}
			if closeErr := conn.Close(); closeErr != nil {
				t.Errorf("close server websocket: %v", closeErr)
			}
			return
		}
		got.mu.Lock()
		got.rpcAuth = r.Header.Get("Authorization")
		got.rpcEdgeKey = r.Header.Get(sandboxserver.Agent37KeyHeader)
		got.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		if _, err := w.Write([]byte(`{"code":0,"msg":"ok","data":{"sandboxId":"sbx-1","kind":"agent","version":"dev","status":{"status":"running","idle":true}}}`)); err != nil {
			t.Errorf("write status response: %v", err)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, got
}

func TestControlClientSendsAgent37AndControlHeaders(t *testing.T) {
	t.Parallel()

	srv, got := newHeaderCaptureServer(t)
	client := sandboxserver.NewControlClient(
		srv.URL,
		"ctrl-secret",
		sandboxserver.WithAgent37Key("sk_live_test_key"),
	)

	res, err := client.GetStatus(t.Context())
	if err != nil {
		t.Fatalf("GetStatus: %v", err)
	}
	if res.GetData().GetSandboxId() != "sbx-1" {
		t.Fatalf("sandbox_id = %q, want sbx-1", res.GetData().GetSandboxId())
	}

	conn, httpRes, err := client.DialDaemonStream(t.Context(), "")
	if httpRes != nil && httpRes.Body != nil {
		if closeErr := httpRes.Body.Close(); closeErr != nil {
			t.Fatalf("close handshake response body: %v", closeErr)
		}
	}
	if err != nil {
		t.Fatalf("DialDaemonStream: %v", err)
	}
	if err := conn.Close(); err != nil {
		t.Fatalf("close client websocket: %v", err)
	}

	got.mu.Lock()
	defer got.mu.Unlock()
	if got.rpcAuth != "Bearer ctrl-secret" || got.rpcEdgeKey != "sk_live_test_key" {
		t.Fatalf("RPC headers = (Authorization=%q, X-Agent37-Key=%q)", got.rpcAuth, got.rpcEdgeKey)
	}
	if got.wsAuth != "Bearer ctrl-secret" || got.wsEdgeKey != "sk_live_test_key" {
		t.Fatalf("WS headers = (Authorization=%q, X-Agent37-Key=%q)", got.wsAuth, got.wsEdgeKey)
	}
}
