package sandboxserver_test

import (
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/chovy-ai/batonai/devtools/internal/sandboxserver"
)

type capturedAuthHeaders struct {
	mu         sync.Mutex
	rpcAuth    string
	rpcEdgeKey string
}

func newHeaderCaptureServer(t *testing.T) (*httptest.Server, *capturedAuthHeaders) {
	t.Helper()
	got := &capturedAuthHeaders{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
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

	got.mu.Lock()
	defer got.mu.Unlock()
	if got.rpcAuth != "Bearer ctrl-secret" || got.rpcEdgeKey != "sk_live_test_key" {
		t.Fatalf("RPC headers = (Authorization=%q, X-Agent37-Key=%q)", got.rpcAuth, got.rpcEdgeKey)
	}
}
