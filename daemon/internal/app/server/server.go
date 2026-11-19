// Package server assembles HTTP routing without opening a listener.
package server

import (
	"net/http"
	"slices"
	"strings"
	"time"

	"connectrpc.com/cors"

	"github.com/chovy-ai/batonai/daemon/internal/infra/auth"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// New assembles the HTTP transport; listening belongs to main.
func New(cfg config.Values, handler daemonv1connect.DaemonServiceHandler, socket stream.Handler) *http.Server {
	mux := http.NewServeMux()
	path, rpcHandler := daemonv1connect.NewDaemonServiceHandler(handler)
	mux.Handle(path, rpcHandler)
	connectHandler := auth.New(cfg.Token()).Wrap(withCORS(cfg.AllowedOrigins(), mux))
	streamHandler := auth.WrapHost(socket)
	transport := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/stream" {
			streamHandler.ServeHTTP(w, r)
			return
		}
		connectHandler.ServeHTTP(w, r)
	})
	return &http.Server{Addr: cfg.ListenAddress(), Handler: transport, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
}

// withCORS restricts browser requests to the exact origins supplied by the parent.
func withCORS(origins []string, next http.Handler) http.Handler {
	allowed := make(map[string]bool, len(origins))
	for _, origin := range origins {
		allowed[origin] = true
	}
	headers := append(cors.AllowedHeaders(), "Authorization")
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		w.Header().Add("Vary", "Origin")
		if origin != "" && !allowed[origin] {
			http.Error(w, "forbidden origin", http.StatusForbidden)
			return
		}
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Timing-Allow-Origin", origin)
			w.Header().Set("Access-Control-Expose-Headers", strings.Join(cors.ExposedHeaders(), ", "))
		}
		if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
			if !allowPreflight(w, origin, r.Header, headers) {
				return
			}
			w.Header().Add("Vary", "Access-Control-Request-Method")
			w.Header().Add("Vary", "Access-Control-Request-Headers")
			w.Header().Set("Access-Control-Allow-Methods", strings.Join(cors.AllowedMethods(), ", "))
			w.Header().Set("Access-Control-Allow-Headers", strings.Join(headers, ", "))
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func allowPreflight(w http.ResponseWriter, origin string, request http.Header, allowed []string) bool {
	method := request.Get("Access-Control-Request-Method")
	if origin == "" || (method != http.MethodPost && method != http.MethodGet) {
		http.Error(w, "forbidden preflight", http.StatusForbidden)
		return false
	}
	for value := range strings.SplitSeq(request.Get("Access-Control-Request-Headers"), ",") {
		name := strings.TrimSpace(value)
		if name != "" && !slices.ContainsFunc(allowed, func(header string) bool { return strings.EqualFold(name, header) }) {
			http.Error(w, "forbidden header", http.StatusForbidden)
			return false
		}
	}
	return true
}
