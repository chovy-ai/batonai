package authimpl

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/config"
)

func TestAuthentication(t *testing.T) {
	t.Parallel()
	middleware := New(&config.Config{TokenValue: "test-secret"})
	handler := middleware.Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for _, test := range []struct {
		name, host, token string
		want              int
	}{
		{"valid", "127.0.0.1:9000", "Bearer test-secret", 204},
		{"localhost", "localhost:9000", "Bearer test-secret", 204},
		{"missing", "127.0.0.1:9000", "", 401},
		{"wrong", "127.0.0.1:9000", "Bearer incorrect", 401},
		{"scheme", "127.0.0.1:9000", "Basic test-secret", 401},
		{"dns rebinding", "attacker.example:9000", "Bearer test-secret", 403},
		{"port mismatch", "127.0.0.1:9001", "Bearer test-secret", 403},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "http://127.0.0.1:9000/rpc", nil)
			r.Host = test.host
			r.Header.Set("Authorization", test.token)
			r = r.WithContext(context.WithValue(r.Context(), http.LocalAddrContextKey, &net.TCPAddr{IP: net.ParseIP("127.0.0.1"), Port: 9000}))
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if w.Code != test.want {
				t.Fatalf("status %d, want %d", w.Code, test.want)
			}
		})
	}
}
