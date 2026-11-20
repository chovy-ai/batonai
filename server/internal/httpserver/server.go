// Package httpserver assembles HTTP routing without opening a listener.
package httpserver

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/chovy-ai/batonai/server/internal/config"
	"github.com/chovy-ai/batonai/server/internal/rpc"
	"github.com/chovy-ai/batonai/shared/gen/batonai/server/v1/serverv1connect"
)

// New assembles the HTTP transport; listening belongs to main.
func New(cfg config.Values, handler serverv1connect.ServerServiceHandler, logger *slog.Logger) *http.Server {
	mux := http.NewServeMux()
	path, rpcHandler := serverv1connect.NewServerServiceHandler(handler, rpc.Options(logger))
	mux.Handle(path, rpcHandler)
	var transport http.Handler = mux
	return &http.Server{Addr: cfg.ListenAddress(), Handler: transport, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
}
