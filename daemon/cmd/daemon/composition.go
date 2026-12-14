package main

import (
	"log/slog"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/system"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/cloudresource"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	moddelegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation"
	modfile "github.com/chovy-ai/batonai/daemon/internal/modules/file"
	modgithub "github.com/chovy-ai/batonai/daemon/internal/modules/github"
	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
	modprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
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

func provideAgentConversationModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	agents agentrun.Service,
	adapters agentrunimpl.Adapters,
	files filestore.Service,
	resources cloudresource.Service,
	hub stream.Hub,
	jobs asyncjobqueue.Service,
	sched scheduler.Service,
	credentials credential.Service,
	listener httpserver.Server,
	executable string,
	paths home.Paths,
	cfg config.Values,
	logger *slog.Logger,
) *modagentconv.Module {
	providers := make([]convcontract.Provider, 0, len(adapters))
	for provider := range adapters {
		providers = append(providers, provider)
	}
	slices.Sort(providers)
	return modagentconv.New(&modagentconv.Deps{
		Store:           storage,
		Clock:           clk,
		IDs:             ids,
		Agents:          agents,
		Files:           files,
		Resources:       resources,
		Stream:          hub,
		Jobs:            jobs,
		Scheduler:       sched,
		Credentials:     credentials,
		Listener:        listener,
		Executable:      executable,
		Paths:           paths,
		Providers:       providers,
		MaxRunningTurns: cfg.AgentSettings().MaxRunningTurns,
		Logger:          logger,
	})
}

func provideAgentModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	files filestore.Service,
	runtime agentrun.Service,
	paths home.Paths,
	conversations *modagentconv.Module,
	logger *slog.Logger,
) *modagent.Module {
	return modagent.New(&modagent.Deps{
		Store:         storage,
		Clock:         clk,
		IDs:           ids,
		Files:         files,
		Runtime:       runtime,
		Paths:         paths,
		Conversations: conversations.Sessions,
		Logger:        logger,
	})
}

func provideMemoryModule(
	storage store.Store,
	memStore agentmemory.Service,
	agents *modagent.Module,
	conversations *modagentconv.Module,
	logger *slog.Logger,
) *modmemory.Module {
	return modmemory.New(&modmemory.Deps{
		Store:         storage,
		Memory:        memStore,
		Agents:        agents.Definitions,
		Conversations: conversations.Sessions,
		Logger:        logger,
	})
}

func provideDelegationModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	paths home.Paths,
	conversations *modagentconv.Module,
	agents *modagent.Module,
	providers *modprovider.Module,
	jobs asyncjobqueue.Service,
	hub stream.Hub,
	logger *slog.Logger,
) *moddelegation.Module {
	return moddelegation.New(&moddelegation.Deps{
		Store:         storage,
		Clock:         clk,
		IDs:           ids,
		Paths:         paths,
		Conversations: conversations.Conversations,
		Queue:         conversations.Queue,
		Sessions:      conversations.Sessions,
		Agents:        agents.Definitions,
		Providers:     providers.Service,
		Jobs:          jobs,
		Stream:        hub,
		Logger:        logger,
	})
}

func provideRoutes(
	system *system.Handler,
	socket *ws.Handler,
	providers *modprovider.Module,
	githubMod *modgithub.Module,
	conversations *modagentconv.Module,
	agents *modagent.Module,
	memories *modmemory.Module,
	delegations *moddelegation.Module,
	files *modfile.Module,
) *server.Routes {
	connectRoutes := []route.Connect{system.Route}
	connectRoutes = append(connectRoutes, providers.ConnectRoutes...)
	connectRoutes = append(connectRoutes, githubMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, conversations.ConnectRoutes...)
	connectRoutes = append(connectRoutes, agents.ConnectRoutes...)
	connectRoutes = append(connectRoutes, memories.ConnectRoutes...)
	connectRoutes = append(connectRoutes, delegations.ConnectRoutes...)
	connectRoutes = append(connectRoutes, files.ConnectRoutes...)
	connectRoutes = append(connectRoutes, devRoutes()...)
	var toolRoutes []route.Connect
	toolRoutes = append(toolRoutes, memories.ToolRoutes...)
	toolRoutes = append(toolRoutes, delegations.ToolRoutes...)
	return &server.Routes{
		Connect: connectRoutes,
		Tools:   toolRoutes,
		Stream:  socket,
		HTTP:    files.HTTPRoutes,
	}
}

func provideUnits(
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	agents *agentrunimpl.Manager,
	jobs *asyncjobqueueimpl.Service,
	credentials *credentialimpl.Service,
	memStore *agentmemoryimpl.Service,
	conversations *modagentconv.Module,
	delegations *moddelegation.Module,
	listener *httpserverimpl.Server,
	sched *schedulerimpl.Service,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agentrun", Service: agents},
		{Name: "infra/asyncjobqueue", Service: jobs},
		{Name: "infra/credential", Service: credentials},
		{Name: "infra/agentmemory", Service: memStore},
		conversations.Recovery,
		delegations.Recovery,
		// new-module:units
	}
	return append(units,
		lifecycle.Unit{Name: "httpserver", Service: listener},
		lifecycle.Unit{Name: "infra/scheduler", Service: sched},
	)
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
