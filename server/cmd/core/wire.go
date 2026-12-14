//go:build wireinject

package main

import (
	"context"

	"github.com/goforj/wire"

	infohandler "github.com/chovy-ai/batonai/server/internal/core/handler/info"
	resourcehandler "github.com/chovy-ai/batonai/server/internal/core/handler/resource"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource"
	"github.com/chovy-ai/batonai/shared/logging"
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(ctx context.Context, cfg *config) (*application, error) {
	wire.Build(
		logging.ProviderSet, wire.Bind(new(logging.Config), new(*config)),
		infoDeps, info.ProviderSet, infohandler.New,
		newOptionalResource,
		newServer, newApplication,
	)
	return nil, nil
}

func initResource(ctx context.Context, cfg *config) (*resourceBundle, error) {
	wire.Build(
		newStore, newBlob,
		resourceDeps, resource.ProviderSet, resourcehandler.New,
		newResourceBundle,
	)
	return nil, nil
}
