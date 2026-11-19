//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/app/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket/ticketimpl"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values) (*application, func(), error) {
	wire.Build(logging.ProviderSet, wire.Bind(new(logging.Config), new(config.Values)),
		system.New, ws.New, server.New, provideRoutes, nativeimpl.ProviderSet, streamimpl.ProviderSet,
		ticketimpl.ProviderSet, httpserverimpl.ProviderSet, provideUnits, bootstrap.New, newApplication)
	return nil, nil, nil
}
