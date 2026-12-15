package registryimpl

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
)

func TestRESTClientRegisterNotFoundIsRetryable(t *testing.T) {
	t.Parallel()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if _, err := w.Write([]byte(`{"code":302001,"msg":"sandbox not found","trace_id":"t1","data":null}`)); err != nil {
			t.Errorf("write response: %v", err)
		}
	}))
	t.Cleanup(srv.Close)

	client := NewREST(srv.Client(), srv.URL, "tok")
	_, err := client.Register(t.Context(), "agent", "v1", 1, "disk-1")
	if err == nil {
		t.Fatal("expected error")
	}
	if errors.Is(err, registry.ErrRejected) {
		t.Fatalf("sandbox_not_found must be retryable, not ErrRejected: %v", err)
	}
	if !errors.Is(err, registry.ErrNotFound) {
		t.Fatalf("sandbox_not_found must wrap registry.ErrNotFound, got: %v", err)
	}
}

func TestRESTClientRegisterUnauthenticatedIsRejected(t *testing.T) {
	t.Parallel()

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if _, err := w.Write([]byte(`{"code":100003,"msg":"authentication required","trace_id":"t2","data":null}`)); err != nil {
			t.Errorf("write response: %v", err)
		}
	}))
	t.Cleanup(srv.Close)

	client := NewREST(srv.Client(), srv.URL, "tok")
	_, err := client.Register(t.Context(), "agent", "v1", 1, "disk-1")
	if !errors.Is(err, registry.ErrRejected) {
		t.Fatalf("expected ErrRejected for unauthenticated, got %v", err)
	}
}
