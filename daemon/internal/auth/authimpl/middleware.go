// Package authimpl protects the daemon HTTP endpoint from untrusted local callers.
package authimpl

import (
	"crypto/sha256"
	"crypto/subtle"
	"net"
	"net/http"
	"strings"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/auth"
	"github.com/chovy-ai/batonai/daemon/internal/config"
)

// Middleware validates Host and bearer credentials before dispatching requests.
type Middleware struct{ tokenHash [32]byte }

var _ auth.Middleware = (*Middleware)(nil)

// New hashes the configured secret once; no listener or goroutine is started.
func New(cfg config.Values) *Middleware {
	return &Middleware{tokenHash: sha256.Sum256([]byte(cfg.Token()))}
}

// WrapHost rejects requests addressed to a different host or port.
func (m *Middleware) WrapHost(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, port, err := net.SplitHostPort(r.Host)
		local, ok := r.Context().Value(http.LocalAddrContextKey).(net.Addr)
		localPort := ""
		if ok {
			_, localPort, _ = net.SplitHostPort(local.String())
		}
		if err != nil || (host != "127.0.0.1" && host != "localhost") || port == "" || port != localPort {
			http.Error(w, "forbidden host", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Authorized checks the sole bearer credential against the configured token.
func (m *Middleware) Authorized(r *http.Request) bool {
	values := r.Header.Values("Authorization")
	if len(values) != 1 {
		return false
	}
	value, ok := strings.CutPrefix(values[0], "Bearer ")
	candidate := sha256.Sum256([]byte(value))
	return ok && subtle.ConstantTimeCompare(m.tokenHash[:], candidate[:]) == 1
}

// Wrap protects the RPC routes while allowing host-checked browser preflight.
func (m *Middleware) Wrap(next http.Handler) http.Handler {
	return m.WrapHost(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Browser preflight cannot carry credentials; CORS authorizes its origin and headers.
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			next.ServeHTTP(w, r)
			return
		}
		if !m.Authorized(r) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	}))
}

// ProviderSet binds the middleware contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(auth.Middleware), new(*Middleware)))
