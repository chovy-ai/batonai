//go:build wireinject

package main

import (
	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg *config) (*application, error) {
	wire.Build(
		logging.ProviderSet, wire.Bind(new(logging.Config), new(*config)),
		newClients, newServer, newApplication,
	)
	return nil, nil
}
