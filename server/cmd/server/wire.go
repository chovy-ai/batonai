//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/server/internal/config"
	"github.com/chovy-ai/batonai/server/internal/httpserver"
	"github.com/chovy-ai/batonai/server/internal/info/infoimpl"
	"github.com/chovy-ai/batonai/server/internal/rpc"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values) (*application, func(), error) {
	wire.Build(logging.ProviderSet, wire.Bind(new(logging.Config), new(config.Values)), infoimpl.ProviderSet, rpc.ProviderSet, httpserver.New, newApplication)
	return nil, nil, nil
}
