//go:build wireinject

package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/app/agent"
	"github.com/chovy-ai/batonai/daemon/internal/app/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/app/file"
	"github.com/chovy-ai/batonai/daemon/internal/app/provider"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/app/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/app/system"
	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	bizagentimpl "github.com/chovy-ai/batonai/daemon/internal/biz/agent/agentimpl"
	bizagentconversationimpl "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation/agentconversationimpl"
	bizfileimpl "github.com/chovy-ai/batonai/daemon/internal/biz/file/fileimpl"
	bizproviderimpl "github.com/chovy-ai/batonai/daemon/internal/biz/provider/providerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	platformagentmemoryimpl "github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl"
	platformasyncjobqueueimpl "github.com/chovy-ai/batonai/daemon/internal/platform/asyncjobqueue/asyncjobqueueimpl"
	platformcredentialimpl "github.com/chovy-ai/batonai/daemon/internal/platform/credential/credentialimpl"
	platformfilestoreimpl "github.com/chovy-ai/batonai/daemon/internal/platform/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket/ticketimpl"
	// new-module:imports
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values, paths home.Paths, logger *slog.Logger, executable string) (*application, func(), error) {
	wire.Build(
		platformasyncjobqueueimpl.ProviderSet,
		platformfilestoreimpl.ProviderSet,
		bizfileimpl.ProviderSet,
		bizproviderimpl.ProviderSet,
		bizagentconversationimpl.ProviderSet,
		bizagentimpl.ProviderSet,
		platformagentmemoryimpl.ProviderSet,
		platformcredentialimpl.ProviderSet,
		// new-module:providers
		provider.New, agent.New, agentconversation.New, file.New,
		wire.Bind(new(platformfilestoreimpl.Location), new(home.Paths)),
		wire.Bind(new(processimpl.Location), new(home.Paths)), processimpl.ProviderSet, provideAdapters, agentrunimpl.ProviderSet, wire.Bind(new(storeimpl.Location), new(home.Paths)), storeimpl.ProviderSet, provideClock, provideIDs, trace.New, system.New, ws.New, server.New, provideRoutes, nativeimpl.ProviderSet, streamimpl.ProviderSet,
		ticketimpl.ProviderSet, httpserverimpl.ProviderSet, provideUnits, bootstrap.New, newApplication)
	return nil, nil, nil
}
