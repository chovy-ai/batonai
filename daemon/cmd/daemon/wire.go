//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/auth/authimpl"
	"github.com/chovy-ai/batonai/daemon/internal/config"
	"github.com/chovy-ai/batonai/daemon/internal/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/info/infoimpl"
	"github.com/chovy-ai/batonai/daemon/internal/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/rpc"
	"github.com/chovy-ai/batonai/daemon/internal/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/ticket/ticketimpl"
	"github.com/chovy-ai/batonai/daemon/internal/tlscert/tlscertimpl"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values) (*application, func(), error) {
	wire.Build(logging.ProviderSet, wire.Bind(new(logging.Config), new(config.Values)),
		infoimpl.ProviderSet, rpc.ProviderSet, rpc.StreamProviderSet, httpserver.New, authimpl.ProviderSet,
		nativeimpl.ProviderSet, streamimpl.ProviderSet, ticketimpl.ProviderSet, tlscertimpl.ProviderSet, newApplication)
	return nil, nil, nil
}
