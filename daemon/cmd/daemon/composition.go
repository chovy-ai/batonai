package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

func provideRoutes(system *system.Handler, socket *ws.Handler) server.Routes {
	path, handler := daemonv1connect.NewDaemonServiceHandler(system)
	return server.Routes{
		Connect: []server.Route{{Path: path, Handler: handler}},
		Stream:  socket,
	}
}

func provideUnits(hub *streamimpl.Hub, listener *httpserverimpl.Server) []lifecycle.Unit {
	return []lifecycle.Unit{
		{Name: "stream", Service: hub},
		{Name: "httpserver", Service: listener},
	}
}
