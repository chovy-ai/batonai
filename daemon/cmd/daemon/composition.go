package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/system"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	platformagentmemoryimpl "github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	platformasyncjobqueueimpl "github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	platformcredentialimpl "github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	infraim "github.com/chovy-ai/batonai/daemon/internal/infra/im"
	platformimimpl "github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	modfile "github.com/chovy-ai/batonai/daemon/internal/modules/file"
	modgithub "github.com/chovy-ai/batonai/daemon/internal/modules/github"
	modim "github.com/chovy-ai/batonai/daemon/internal/modules/im"
	modissue "github.com/chovy-ai/batonai/daemon/internal/modules/issue"
	modproject "github.com/chovy-ai/batonai/daemon/internal/modules/project"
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

func provideAgentModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	files filestore.Service,
	runtime agentrun.Service,
	memory agentmemory.Service,
	credentials credential.Service,
	listener httpserver.Server,
	paths home.Paths,
	hub stream.Hub,
	logger *slog.Logger,
	executable string,
) *modagent.Module {
	return modagent.New(&modagent.Deps{
		Store:       storage,
		Clock:       clk,
		IDs:         ids,
		Files:       files,
		Runtime:     runtime,
		Memory:      memory,
		Credentials: credentials,
		Listener:    listener,
		Paths:       paths,
		Stream:      hub,
		Logger:      logger,
		Executable:  executable,
	})
}

func provideAgentConversationModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	runtime agentrun.Service,
	files filestore.Service,
	hub stream.Hub,
	logger *slog.Logger,
	paths home.Paths,
	credentials credential.Service,
	listener httpserver.Server,
	executable string,
) *modagentconv.Module {
	return modagentconv.New(&modagentconv.Deps{
		Store:       storage,
		Clock:       clk,
		IDs:         ids,
		Runtime:     runtime,
		Files:       files,
		Stream:      hub,
		Logger:      logger,
		Paths:       paths,
		Credentials: credentials,
		Listener:    listener,
		Executable:  executable,
	})
}

func provideProjectModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	agents *modagent.Module,
	worktrees worktree.Service,
	paths home.Paths,
	hub stream.Hub,
	logger *slog.Logger,
) *modproject.Module {
	return modproject.New(&modproject.Deps{
		Store:     storage,
		Clock:     clk,
		IDs:       ids,
		Agents:    agents.Definitions,
		Worktrees: worktrees,
		Paths:     paths,
		Stream:    hub,
		Logger:    logger,
	})
}

func provideIssueModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	files filestore.Service,
	runtime agentrun.Service,
	credentials credential.Service,
	listener httpserver.Server,
	worktrees worktree.Service,
	jobs asyncjobqueue.Service,
	paths home.Paths,
	hub stream.Hub,
	logger *slog.Logger,
	executable string,
	projects *modproject.Module,
	agents *modagent.Module,
) *modissue.Module {
	return modissue.New(&modissue.Deps{
		Store:       storage,
		Clock:       clk,
		IDs:         ids,
		Files:       files,
		Runtime:     runtime,
		Credentials: credentials,
		Listener:    listener,
		Worktrees:   worktrees,
		Jobs:        jobs,
		Paths:       paths,
		Stream:      hub,
		Logger:      logger,
		Executable:  executable,
		Projects:    projects.Service,
		AgentDefs:   agents.Definitions,
		AgentSkills: agents.Skills,
		AgentMemory: agents.Memory,
	})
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

func provideIMModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	sealer credential.Sealer,
	runtime infraim.Runtime,
	jobs asyncjobqueue.Service,
	files filestore.Service,
	hub stream.Hub,
	agents *modagent.Module,
	logger *slog.Logger,
) *modim.Module {
	return modim.New(&modim.Deps{
		Store:         storage,
		Clock:         clk,
		IDs:           ids,
		Sealer:        sealer,
		Runtime:       runtime,
		Jobs:          jobs,
		Files:         files,
		Stream:        hub,
		AgentDefs:     agents.Definitions,
		AgentSessions: agents.Sessions,
		Logger:        logger,
	})
}

func provideRoutes(system *system.Handler, socket *ws.Handler, providers *modprovider.Module, agents *modagent.Module, projects *modproject.Module, issues *modissue.Module, githubMod *modgithub.Module, conversations *modagentconv.Module, files *modfile.Module, imMod *modim.Module) *server.Routes {
	connectRoutes := []route.Connect{system.Route}
	connectRoutes = append(connectRoutes, providers.ConnectRoutes...)
	connectRoutes = append(connectRoutes, agents.ConnectRoutes...)
	connectRoutes = append(connectRoutes, projects.ConnectRoutes...)
	connectRoutes = append(connectRoutes, issues.ConnectRoutes...)
	connectRoutes = append(connectRoutes, githubMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, conversations.ConnectRoutes...)
	connectRoutes = append(connectRoutes, files.ConnectRoutes...)
	connectRoutes = append(connectRoutes, imMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, devRoutes()...)
	toolRoutes := make([]route.Connect, 0, len(agents.ToolRoutes)+len(issues.ToolRoutes)+len(conversations.ToolRoutes))
	toolRoutes = append(toolRoutes, agents.ToolRoutes...)
	toolRoutes = append(toolRoutes, issues.ToolRoutes...)
	toolRoutes = append(toolRoutes, conversations.ToolRoutes...)
	return &server.Routes{
		Connect: connectRoutes,
		Stream:  socket,
		Tools:   toolRoutes,
		HTTP:    files.HTTPRoutes,
	}
}

func provideUnits(
	storage *storeimpl.Store,
	processes *processimpl.Manager,
	hub *streamimpl.Hub,
	agents *agentrunimpl.Manager,
	listener *httpserverimpl.Server,
	platformasyncjobqueue *platformasyncjobqueueimpl.Service,
	agentConvMod *modagentconv.Module,
	agentMod *modagent.Module,
	issueMod *modissue.Module,
	imMod *modim.Module,
	platformim *platformimimpl.Manager,
	platformagentmemory *platformagentmemoryimpl.Service,
	platformcredential *platformcredentialimpl.Service,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agentrun", Service: agents},
		{Name: "infra/asyncjobqueue", Service: platformasyncjobqueue},
		agentConvMod.Unit,
		{Name: "infra/agentmemory", Service: platformagentmemory},
		{Name: "infra/credential", Service: platformcredential},
		agentMod.Unit,
		issueMod.RecoverUnit,
		imMod.Unit,
		// new-module:units
	}
	return append(units,
		lifecycle.Unit{Name: "httpserver", Service: listener},
		issueMod.DispatchUnit,
		lifecycle.Unit{Name: "infra/im", Service: platformim},
	)
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }
