package agent37

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
)

func newFakeAgent37Server(t *testing.T) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Agent37-Key") != "a37-secret" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		handleFakeAgent37Request(t, w, r)
	}))
}

func handleFakeAgent37Request(t *testing.T, w http.ResponseWriter, r *http.Request) {
	t.Helper()
	switch {
	case r.Method == http.MethodPost && r.URL.Path == "/v1/instances":
		var body map[string]any
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("decode create body: %v", err)
		}
		if body["template"] != "batonai-agent-go" || body["type"] != "vm" || body["mount_path"] != "/home/node" {
			t.Errorf("unexpected create body: %+v", body)
		}
		writeJSONResp(t, w, map[string]any{
			"id":     "inst-99",
			"url":    "https://inst-99.agent37.app",
			"status": "starting",
		})
	case r.Method == http.MethodPost && r.URL.Path == "/v1/instances/inst-99/start":
		writeJSONResp(t, w, map[string]any{
			"id":     "inst-99",
			"status": "running",
		})
	case r.Method == http.MethodDelete && r.URL.Path == "/v1/instances/inst-99":
		w.WriteHeader(http.StatusNoContent)
	default:
		http.NotFound(w, r)
	}
}

func writeJSONResp(t *testing.T, w http.ResponseWriter, body map[string]any) {
	t.Helper()
	if err := json.NewEncoder(w).Encode(body); err != nil {
		t.Errorf("encode response: %v", err)
	}
}

func TestAgent37ClientCreateStartDelete(t *testing.T) {
	t.Parallel()
	srv := newFakeAgent37Server(t)
	defer srv.Close()

	cli := New(Config{BaseURL: srv.URL, APIKey: "a37-secret", HTTPClient: srv.Client()})
	ctx := t.Context()

	inst, err := cli.CreateInstance(ctx, &biz.VendorCreateRequest{
		Name:         "batonai-sb1",
		Template:     "batonai-agent-go",
		InstanceType: "vm",
		MountPath:    "/home/node",
		Env:          map[string]string{"BATONAI_SERVER_URL": "https://api.example.com"},
	})
	if err != nil {
		t.Fatalf("CreateInstance: %v", err)
	}
	if inst.VendorInstanceID != "inst-99" || inst.EndpointURL != "https://inst-99.agent37.app" {
		t.Fatalf("unexpected instance: %+v", inst)
	}
	if _, err := cli.StartInstance(ctx, "inst-99"); err != nil {
		t.Fatalf("StartInstance: %v", err)
	}
	if err := cli.DeleteInstance(ctx, "inst-99"); err != nil {
		t.Fatalf("DeleteInstance: %v", err)
	}
}
