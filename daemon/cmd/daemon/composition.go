package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	// new-module:imports
)

func provideRoutes(system *system.Handler, socket *ws.Handler) server.Routes {
	return server.Routes{
		Connect: append([]server.Route{system.Route}, devRoutes()...),
		Stream:  socket,
	}
}

func provideUnits(
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	agents *agentimpl.Manager,
	listener *httpserverimpl.Server,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agent", Service: agents},
		// new-module:units
	}
	return append(units, lifecycle.Unit{Name: "httpserver", Service: listener})
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
