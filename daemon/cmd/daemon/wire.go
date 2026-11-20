//go:build wireinject

package main

import (
	"log/slog"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/app/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket/ticketimpl"
	// new-module:imports
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values, paths home.Paths, logger *slog.Logger) (*application, func(), error) {
	wire.Build(
		// new-module:providers
		wire.Bind(new(processimpl.Location), new(home.Paths)), processimpl.ProviderSet, provideAdapters, agentimpl.ProviderSet, wire.Bind(new(storeimpl.Location), new(home.Paths)), storeimpl.ProviderSet, provideClock, provideIDs, trace.New, system.New, ws.New, server.New, provideRoutes, nativeimpl.ProviderSet, streamimpl.ProviderSet,
		ticketimpl.ProviderSet, httpserverimpl.ProviderSet, provideUnits, bootstrap.New, newApplication)
	return nil, nil, nil
}
