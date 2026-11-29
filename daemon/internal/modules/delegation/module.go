// Package delegation assembles task assignment, child routing and main-session wakeups.
package delegation

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	agent "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	conversation "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps is the downstream DAG; neither session owner depends on delegation.
type (
	Deps struct {
		Store            store.Store
		Clock            clock.Clock
		Runtime          agentrun.Service
		Context          sessioncontext.Service
		Conversations    conversation.ConversationService
		Queue            conversation.QueueService
		AgentDefinitions agent.DefinitionService
		AgentSessions    agent.SessionService
		Credentials      credential.Service
		Jobs             asyncjobqueue.Service
		Stream           stream.Hub
		Logger           *slog.Logger
	}
	// Module exposes authenticated RPC routes and recovery to the composition root.
	Module struct {
		Service       contract.Service
		ConnectRoutes []route.Connect
		ToolRoutes    []route.Connect
		Unit          lifecycle.Unit
	}
)

// New registers committed observations and transactional deletion hooks before startup.
func New(deps *Deps) *Module {
	repo := persistence.NewRepo(deps.Store)
	owners := downstream.NewOwners(deps.Runtime, deps.Conversations, deps.Queue, deps.AgentDefinitions, deps.AgentSessions, deps.Logger)
	manager := task.New(repo, repo, deps.Runtime, deps.Context, owners, deps.Credentials, deps.Jobs, downstream.NewPublisher(deps.Stream, deps.Logger), deps.Clock, deps.Logger)
	deps.Conversations.ObserveEvents(func(ctx context.Context, _, runtimeID string, events []conversation.Event) {
		manager.Observe(ctx, runtimeID, events)
	})
	deps.AgentSessions.ObserveEvents(func(ctx context.Context, _, _, runtimeID string, events []agent.SessionEvent) {
		manager.Observe(ctx, runtimeID, events)
	})
	deps.Conversations.BeforeDelete(manager.BeforeDelete)
	deps.AgentSessions.BeforeDelete(manager.BeforeDelete)
	ui := service.NewDelegationService(manager)
	tool := service.NewDelegationToolService(manager)
	return &Module{Service: manager, ConnectRoutes: []route.Connect{ui.Route}, ToolRoutes: []route.Connect{tool.Route}, Unit: lifecycle.Unit{Name: "modules/delegation", Service: lifecycle.StarterFunc(manager.Recover)}}
}
