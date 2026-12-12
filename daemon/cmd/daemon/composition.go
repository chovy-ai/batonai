package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/system"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/ws"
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
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler"
	platformschedulerimpl "github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	moddelegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation"
	delegationcontract "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	modfile "github.com/chovy-ai/batonai/daemon/internal/modules/file"
	modgithub "github.com/chovy-ai/batonai/daemon/internal/modules/github"
	modim "github.com/chovy-ai/batonai/daemon/internal/modules/im"
	modissue "github.com/chovy-ai/batonai/daemon/internal/modules/issue"
	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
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

func provideMemoryModule(
	paths home.Paths,
	runtime agentrun.Service,
	jobs asyncjobqueue.Service,
	sched scheduler.Service,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *modmemory.Module {
	return modmemory.New(&modmemory.Deps{
		Paths:     paths,
		Runtime:   runtime,
		Jobs:      jobs,
		Scheduler: sched,
		Clock:     clk,
		IDs:       ids,
		Logger:    logger,
	})
}

func provideAgentModule(
	storage store.Store,
	clk clock.Clock,
	ids idgen.Generator,
	files filestore.Service,
	runtime agentrun.Service,
	memories *modmemory.Module,
	credentials credential.Service,
	listener httpserver.Server,
	paths home.Paths,
	hub stream.Hub,
	logger *slog.Logger,
	executable string,
) *modagent.Module {
	return modagent.New(&modagent.Deps{
		Tools:       agentDelegationTools(),
		Store:       storage,
		Clock:       clk,
		IDs:         ids,
		Files:       files,
		Runtime:     runtime,
		Memory:      memories.Sessions,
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
	memories *modmemory.Module,
	hub stream.Hub,
	logger *slog.Logger,
	paths home.Paths,
	credentials credential.Service,
	listener httpserver.Server,
	executable string,
) *modagentconv.Module {
	return modagentconv.New(&modagentconv.Deps{
		Tools:       conversationDelegationTools(),
		Store:       storage,
		Clock:       clk,
		IDs:         ids,
		Runtime:     runtime,
		Memory:      memories.Sessions,
		Stream:      hub,
		Logger:      logger,
		Paths:       paths,
		Credentials: credentials,
		Listener:    listener,
		Executable:  executable,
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
	agents *modagent.Module,
	memories *modmemory.Module,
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
		AgentDefs:   agents.Definitions,
		AgentSkills: agents.Skills,
		Memory:      memories.Sessions,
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

func provideRoutes(system *system.Handler, socket *ws.Handler, providers *modprovider.Module, memories *modmemory.Module, agents *modagent.Module, issues *modissue.Module, githubMod *modgithub.Module, conversations *modagentconv.Module, files *modfile.Module, imMod *modim.Module, delegations *moddelegation.Module) *server.Routes {
	connectRoutes := []route.Connect{system.Route}
	connectRoutes = append(connectRoutes, providers.ConnectRoutes...)
	connectRoutes = append(connectRoutes, memories.ConnectRoutes...)
	connectRoutes = append(connectRoutes, agents.ConnectRoutes...)
	connectRoutes = append(connectRoutes, issues.ConnectRoutes...)
	connectRoutes = append(connectRoutes, githubMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, conversations.ConnectRoutes...)
	connectRoutes = append(connectRoutes, files.ConnectRoutes...)
	connectRoutes = append(connectRoutes, imMod.ConnectRoutes...)
	connectRoutes = append(connectRoutes, delegations.ConnectRoutes...)
	connectRoutes = append(connectRoutes, devRoutes()...)
	toolRoutes := make([]route.Connect, 0, len(memories.ToolRoutes)+len(issues.ToolRoutes)+len(delegations.ToolRoutes))
	toolRoutes = append(toolRoutes, memories.ToolRoutes...)
	toolRoutes = append(toolRoutes, issues.ToolRoutes...)
	toolRoutes = append(toolRoutes, delegations.ToolRoutes...)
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
	platformscheduler *platformschedulerimpl.Service,
	platformcredential *platformcredentialimpl.Service,
	delegations *moddelegation.Module,
	// new-module:parameters
) []lifecycle.Unit {
	units := []lifecycle.Unit{
		{Name: "store", Service: storage},
		{Name: "process", Service: processes},
		{Name: "stream", Service: hub},
		{Name: "agentrun", Service: agents},
		{Name: "infra/asyncjobqueue", Service: platformasyncjobqueue},
		agentConvMod.Unit,
		{Name: "infra/credential", Service: platformcredential},
		agentMod.Unit,
		issueMod.RecoverUnit,
		imMod.Unit,
		// new-module:units
	}
	return append(units,
		lifecycle.Unit{Name: "httpserver", Service: listener},
		delegations.Unit,
		issueMod.DispatchUnit,
		lifecycle.Unit{Name: "infra/im", Service: platformim},
		lifecycle.Unit{Name: "infra/scheduler", Service: platformscheduler},
	)
}

func provideClock() clock.Clock { return clock.System{} }

func provideIDs() idgen.Generator { return idgen.UUIDv7{} }

func conversationDelegationTools() convcontract.ToolLaunch {
	return convcontract.ToolLaunch{Name: delegationcontract.ServerName, Args: []string{"mcp", "delegation"}, Tools: delegationcontract.ToolNames(), TokenPrefix: delegationcontract.TokenPrefix, Instructions: delegationcontract.MainInstructions, Mentions: delegationcontract.MentionsContext}
}

func agentDelegationTools() agentcontract.ToolLaunch {
	return agentcontract.ToolLaunch{Name: delegationcontract.ServerName, Args: []string{"mcp", "delegation"}, Tools: delegationcontract.ToolNames(), TokenPrefix: delegationcontract.TokenPrefix, Instructions: delegationcontract.MainInstructions, Mentions: delegationcontract.MentionsContext}
}

func provideDelegationModule(storage store.Store, clk clock.Clock, runtime agentrun.Service, sessionContext sessioncontext.Service, conversations *modagentconv.Module, agents *modagent.Module, credentials credential.Service, jobs asyncjobqueue.Service, hub stream.Hub, logger *slog.Logger) *moddelegation.Module {
	return moddelegation.New(&moddelegation.Deps{Store: storage, Clock: clk, Runtime: runtime, Context: sessionContext, Conversations: conversations.Conversations, Queue: conversations.Queue, AgentDefinitions: agents.Definitions, AgentSessions: agents.Sessions, Credentials: credentials, Jobs: jobs, Stream: hub, Logger: logger})
}
