//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket/ticketimpl"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values) (*application, func(), error) {
	wire.Build(logging.ProviderSet, wire.Bind(new(logging.Config), new(config.Values)),
		system.New, wire.Bind(new(daemonv1connect.DaemonServiceHandler), new(*system.Handler)),
		ws.New, wire.Bind(new(stream.Handler), new(*ws.Handler)), server.New,
		nativeimpl.ProviderSet, streamimpl.ProviderSet, ticketimpl.ProviderSet, newApplication)
	return nil, nil, nil
}
