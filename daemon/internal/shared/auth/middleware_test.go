package auth

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAuthentication(t *testing.T) {
	t.Parallel()
	middleware := New("test-secret", slog.New(slog.DiscardHandler))
	loopback := &net.TCPAddr{IP: net.ParseIP("127.0.0.1"), Port: 9000}
	socket := &net.UnixAddr{Net: "unix"} // one end of a socket pair has no name
	handler := middleware.Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNoContent) }))
	for _, test := range []struct {
		name, host, token string
		local             net.Addr
		want              int
	}{
		{"valid", "127.0.0.1:9000", "Bearer test-secret", loopback, 204},
		{"localhost", "localhost:9000", "Bearer test-secret", loopback, 204},
		{"missing", "127.0.0.1:9000", "", loopback, 401},
		{"wrong", "127.0.0.1:9000", "Bearer incorrect", loopback, 401},
		{"scheme", "127.0.0.1:9000", "Basic test-secret", loopback, 401},
		{"dns rebinding", "attacker.example:9000", "Bearer test-secret", loopback, 403},
		{"port mismatch", "127.0.0.1:9001", "Bearer test-secret", loopback, 403},
		{"socket pair", "executor", "Bearer test-secret", socket, 204},
		{"socket pair without token", "executor", "", socket, 401},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			r := httptest.NewRequestWithContext(t.Context(), http.MethodPost, "http://127.0.0.1:9000/rpc", nil)
			r.Host = test.host
			r.Header.Set("Authorization", test.token)
			r = r.WithContext(context.WithValue(r.Context(), http.LocalAddrContextKey, test.local))
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if w.Code != test.want {
				t.Fatalf("status %d, want %d", w.Code, test.want)
			}
		})
	}
}
