//go:build wireinject

package main

import (
	"log/slog"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/system"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	platformasyncjobqueueimpl "github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	platformcloudresourceimpl "github.com/chovy-ai/batonai/daemon/internal/infra/cloudresource/cloudresourceimpl"
	platformcredentialimpl "github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	platformfilestoreimpl "github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/github/githubimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	platformschedulerimpl "github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/ticket/ticketimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree/worktreeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	// new-module:imports
)

//go:generate go tool wire gen -generate_command="go tool wire"
func initApp(cfg config.Values, paths home.Paths, logger *slog.Logger, executable string) (*application, func(), error) {
	wire.Build(
		platformasyncjobqueueimpl.ProviderSet,
		platformfilestoreimpl.ProviderSet,
		platformcloudresourceimpl.ProviderSet,
		platformschedulerimpl.ProviderSet,
		platformcredentialimpl.ProviderSet,
		worktreeimpl.ProviderSet,
		githubimpl.ProviderSet,
		provideProviderModule,
		provideFileModule,
		provideGitHubModule,
		provideAgentConversationModule,
		provideAgentModule,
		agentmemoryimpl.ProviderSet,
		provideMemoryModule,
		provideDelegationModule,
		// new-module:providers
		wire.Bind(new(platformfilestoreimpl.Location), new(home.Paths)),
		wire.Bind(new(platformcloudresourceimpl.Location), new(home.Paths)),
		wire.Bind(new(platformcloudresourceimpl.Settings), new(config.Values)),
		wire.Bind(new(processimpl.Location), new(home.Paths)), processimpl.ProviderSet, provideAdapters, agentrunimpl.ProviderSet, wire.Bind(new(storeimpl.Location), new(home.Paths)), storeimpl.ProviderSet, provideClock, provideIDs, trace.New, system.New, ws.New, server.New, provideRoutes, nativeimpl.ProviderSet, streamimpl.ProviderSet,
		ticketimpl.ProviderSet, httpserverimpl.ProviderSet, provideUnits, bootstrap.New, newApplication)
	return nil, nil, nil
}
