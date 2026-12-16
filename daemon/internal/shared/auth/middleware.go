// Package auth protects the daemon HTTP endpoint from untrusted local callers.
package auth

import (
	"crypto/sha256"
	"crypto/subtle"
	"log/slog"
	"net"
	"net/http"
	"strings"
)

// Middleware validates Host and bearer credentials before dispatching requests.
type Middleware struct {
	tokenHash [32]byte
	logger    *slog.Logger
}

// New hashes the configured secret once; no listener or goroutine is started.
func New(token string, logger *slog.Logger) Middleware {
	return Middleware{tokenHash: sha256.Sum256([]byte(token)), logger: logger.With("module", "auth")}
}

// WrapHost rejects requests addressed to a different host or port. The check defends a loopback TCP
// listener against DNS rebinding. Requests on a Unix-domain connection pass: the sandbox executor's
// is one end of a socket pair its parent created, which no browser or other process can reach.
func WrapHost(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		local, ok := r.Context().Value(http.LocalAddrContextKey).(net.Addr)
		if ok && local.Network() == "unix" {
			next.ServeHTTP(w, r)
			return
		}
		host, port, err := net.SplitHostPort(r.Host)
		localPort := ""
		var localErr error
		if ok {
			_, localPort, localErr = net.SplitHostPort(local.String())
		}
		if err != nil || localErr != nil || (host != "127.0.0.1" && host != "localhost") || port == "" || port != localPort {
			http.Error(w, "forbidden host", http.StatusForbidden)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Authorized checks the sole bearer credential against the configured token.
func (m Middleware) Authorized(r *http.Request) bool {
	values := r.Header.Values("Authorization")
	if len(values) != 1 {
		return false
	}
	value, ok := strings.CutPrefix(values[0], "Bearer ")
	candidate := sha256.Sum256([]byte(value))
	return ok && subtle.ConstantTimeCompare(m.tokenHash[:], candidate[:]) == 1
}

// Wrap protects the RPC routes while allowing host-checked browser preflight.
func (m Middleware) Wrap(next http.Handler) http.Handler {
	return WrapHost(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Browser preflight cannot carry credentials; CORS authorizes its origin and headers.
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			next.ServeHTTP(w, r)
			return
		}
		if !m.Authorized(r) {
			m.logger.DebugContext(r.Context(), "reject unauthorized request")
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	}))
}
