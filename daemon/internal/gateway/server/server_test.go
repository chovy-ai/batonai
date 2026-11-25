package server

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

func TestCORS(t *testing.T) {
	t.Parallel()
	handler := withCORS([]string{"app://batonai"}, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusOK) }))
	for _, test := range []struct {
		name, origin, method, requested, headers string
		want                                     int
	}{
		{"allowed", "app://batonai", "POST", "", "", 200},
		{"rejected", "https://attacker.example", "POST", "", "", 403},
		{"no origin", "", "POST", "", "", 200},
		{"preflight", "app://batonai", "OPTIONS", "POST", "authorization, content-type, connect-protocol-version", 204},
		{"rejected preflight", "https://attacker.example", "OPTIONS", "POST", "authorization", 403},
		{"rejected header", "app://batonai", "OPTIONS", "POST", "x-unknown", 403},
		{"rejected method", "app://batonai", "OPTIONS", "DELETE", "authorization", 403},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			r := httptest.NewRequestWithContext(t.Context(), test.method, "http://127.0.0.1:9000/rpc", nil)
			r.Header.Set("Origin", test.origin)
			r.Header.Set("Access-Control-Request-Method", test.requested)
			r.Header.Set("Access-Control-Request-Headers", test.headers)
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if w.Code != test.want {
				t.Fatalf("status %d want %d", w.Code, test.want)
			}
			if test.origin == "app://batonai" && test.want < 300 {
				if w.Header().Get("Access-Control-Allow-Origin") != test.origin ||
					!strings.Contains(w.Header().Get("Access-Control-Expose-Headers"), trace.Header) {
					t.Fatalf("missing origin or trace exposure: %v", w.Header())
				}
			}
		})
	}
}
