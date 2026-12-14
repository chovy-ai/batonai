//go:build wireinject

package main

import (
	"context"

	"github.com/goforj/wire"

	infohandler "github.com/chovy-ai/batonai/server/internal/core/handler/info"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(ctx context.Context, cfg *config) (*application, error) {
	wire.Build(
		logging.ProviderSet, wire.Bind(new(logging.Config), new(*config)),
		infoDeps, info.ProviderSet, infohandler.New,
		newOptionalDomains,
		newServer, newApplication,
	)
	return nil, nil
}
