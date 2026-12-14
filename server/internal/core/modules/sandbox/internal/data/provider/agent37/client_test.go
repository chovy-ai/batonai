package agent37

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
)

func TestAgent37ClientCreateStartDelete(t *testing.T) {
	t.Parallel()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Agent37-Key") != "a37-secret" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/instances":
			if err := json.NewEncoder(w).Encode(map[string]any{
				"id":     "inst-99",
				"url":    "https://inst-99.agent37.app",
				"status": "starting",
			}); err != nil {
				t.Errorf("encode create: %v", err)
			}
		case r.Method == http.MethodPost && r.URL.Path == "/v1/instances/inst-99/start":
			if err := json.NewEncoder(w).Encode(map[string]any{
				"id":     "inst-99",
				"status": "running",
			}); err != nil {
				t.Errorf("encode start: %v", err)
			}
		case r.Method == http.MethodDelete && r.URL.Path == "/v1/instances/inst-99":
			w.WriteHeader(http.StatusNoContent)
		default:
			http.NotFound(w, r)
		}
	}))
	defer srv.Close()

	cli := New(Config{BaseURL: srv.URL, APIKey: "a37-secret", HTTPClient: srv.Client()})
	ctx := t.Context()

	inst, err := cli.CreateInstance(ctx, &biz.VendorCreateRequest{
		Name: "batonai-sb1",
		Env:  map[string]string{"BATONAI_SERVER_URL": "https://api.example.com"},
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
