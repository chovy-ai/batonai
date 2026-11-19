package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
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
	cfg config.Values,
	paths home.Paths,
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	listener *httpserverimpl.Server,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		// new-module:units
	}
	units = append(units, devUnits(cfg, paths, hub)...)
	return append(units, lifecycle.Unit{Name: "httpserver", Service: listener})
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
