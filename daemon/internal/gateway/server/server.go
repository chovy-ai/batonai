// Package server assembles HTTP routing without opening a listener.
package server

import (
	"log/slog"
	"net/http"
	"slices"
	"strings"

	"connectrpc.com/connect"
	"connectrpc.com/cors"

	"github.com/chovy-ai/batonai/daemon/internal/shared/auth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/envelope"
)

// Route returns a Connect service's mount path and handler once options are applied.
type Route = route.Connect

// Routes contains the Connect and WebSocket handlers supplied by the daemon.
type Routes struct {
	Connect []route.Connect
	// Tools are Connect services for daemon subcommands such as `mcp memory`. They skip the
	// renderer's Bearer token and check only Host; each request carries its own HMAC token.
	Tools  []route.Connect
	Stream http.Handler
	HTTP   []route.HTTP
}

// New assembles the HTTP transport without binding a listener.
func New(cfg config.Values, routes *Routes, clock clock.Clock, ids idgen.Generator, tracer trace.Tracer, logger *slog.Logger) http.Handler {
	access := accessLog{clock: clock, ids: ids, tracer: tracer, logger: logger.With("module", "rpc"), token: cfg.Token()}
	options := []connect.HandlerOption{connect.WithInterceptors(connect.UnaryInterceptorFunc(access.wrap)), envelope.JSONCodec()}
	mux := http.NewServeMux()
	for _, route := range routes.Connect {
		path, handler := route(options...)
		mux.Handle(path, handler)
	}
	credentials := auth.New(cfg.Token(), logger)
	connectHandler := credentials.Wrap(withCORS(cfg.AllowedOrigins(), mux))
	httpRoutes := fileRoutes(routes.HTTP, credentials, cfg, &access)
	streamHandler := auth.WrapHost(routes.Stream)
	tools := make(map[string]http.Handler, len(routes.Tools))
	for _, route := range routes.Tools {
		path, handler := route(options...)
		tools[path] = auth.WrapHost(handler)
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		for path, handler := range tools {
			if strings.HasPrefix(r.URL.Path, path) {
				handler.ServeHTTP(w, r)
				return
			}
		}
		if r.URL.Path == "/stream" {
			streamHandler.ServeHTTP(w, r)
			return
		}
		if len(routes.HTTP) > 0 && (r.URL.Path == "/files" || strings.HasPrefix(r.URL.Path, "/files/")) {
			httpRoutes.ServeHTTP(w, r)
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
	headers := append(cors.AllowedHeaders(), "Authorization", "Traceparent", "X-File-Name")
	exposed := strings.Join(append(cors.ExposedHeaders(), trace.Header), ", ")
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
			w.Header().Set("Access-Control-Expose-Headers", exposed)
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
