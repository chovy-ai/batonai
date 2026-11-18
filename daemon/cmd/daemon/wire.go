//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/auth/authimpl"
	"github.com/chovy-ai/batonai/daemon/internal/config"
	"github.com/chovy-ai/batonai/daemon/internal/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/info/infoimpl"
	"github.com/chovy-ai/batonai/daemon/internal/rpc"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values) (*application, func(), error) {
	wire.Build(logging.ProviderSet, wire.Bind(new(logging.Config), new(config.Values)), infoimpl.ProviderSet, rpc.ProviderSet, httpserver.New, authimpl.ProviderSet, newApplication)
	return nil, nil, nil
}
