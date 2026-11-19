// Package server assembles HTTP routing without opening a listener.
package server

import (
	"net/http"
	"slices"
	"strings"

	"connectrpc.com/cors"

	"github.com/chovy-ai/batonai/daemon/internal/infra/auth"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
)

// Route pairs a Connect service's mount path and handler.
type Route struct {
	Path    string
	Handler http.Handler
}

// Routes contains the Connect and WebSocket handlers supplied by the daemon.
type Routes struct {
	Connect []Route
	Stream  http.Handler
}

// New assembles the HTTP transport without binding a listener.
func New(cfg config.Values, routes Routes) http.Handler {
	mux := http.NewServeMux()
	for _, route := range routes.Connect {
		mux.Handle(route.Path, route.Handler)
	}
	connectHandler := auth.New(cfg.Token()).Wrap(withCORS(cfg.AllowedOrigins(), mux))
	streamHandler := auth.WrapHost(routes.Stream)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/stream" {
			streamHandler.ServeHTTP(w, r)
			return
		}
		connectHandler.ServeHTTP(w, r)
	})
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
