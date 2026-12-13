package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/system"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	modfile "github.com/chovy-ai/batonai/daemon/internal/modules/file"
	modgithub "github.com/chovy-ai/batonai/daemon/internal/modules/github"
	modprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	// new-module:imports
)

func provideProviderModule(runtime agentrun.Service) *modprovider.Module {
	return modprovider.New(modprovider.Deps{Runtime: runtime})
}

func provideFileModule(files filestore.Service, logger *slog.Logger) *modfile.Module {
	return modfile.New(modfile.Deps{Files: files, Logger: logger})
}

func provideGitHubModule(
	gh infragh.Service,
	worktrees worktree.Service,
	paths home.Paths,
	hub stream.Hub,
	logger *slog.Logger,
) *modgithub.Module {
	return modgithub.New(&modgithub.Deps{
		GitHub:    gh,
		Worktrees: worktrees,
		Paths:     paths,
		Stream:    hub,
		Logger:    logger,
	})
}

func provideRoutes(system *system.Handler, socket *ws.Handler, providers *modprovider.Module, githubMod *modgithub.Module, files *modfile.Module) *server.Routes {
	connectRoutes := []route.Connect{system.Route}
	connectRoutes = append(connectRoutes, providers.ConnectRoutes...)
	connectRoutes = append(connectRoutes, githubMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, files.ConnectRoutes...)
	connectRoutes = append(connectRoutes, devRoutes()...)
	return &server.Routes{
		Connect: connectRoutes,
		Stream:  socket,
		HTTP:    files.HTTPRoutes,
	}
}

func provideUnits(
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	agents *agentrunimpl.Manager,
	listener *httpserverimpl.Server,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agentrun", Service: agents},
		// new-module:units
	}
	return append(units, lifecycle.Unit{Name: "httpserver", Service: listener})
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
