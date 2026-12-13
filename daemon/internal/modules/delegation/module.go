// Package delegation self-assembles the 2-level delegation tree module.
package delegation

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/service"
	providercontract "github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure and downstream contracts required to assemble the delegation module.
type Deps struct {
	Store         store.Store
	Clock         clock.Clock
	IDs           idgen.Generator
	Paths         home.Paths
	Conversations convcontract.ConversationService
	Queue         convcontract.QueueService
	Sessions      convcontract.Sessions
	Agents        agentcontract.DefinitionService
	Providers     providercontract.Service
	Jobs          asyncjobqueue.Service
	Stream        stream.Hub
	Logger        *slog.Logger
}

// Module exposes delegation's contract, Connect/Tool routes, and startup recovery unit.
type Module struct {
	Service       contract.Service
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
	Recovery      lifecycle.Unit
}

// New assembles the delegation module and registers its hooks on agentconversation.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	repo := persistence.NewRepo(deps.Store)
	convACL := downstream.NewConversationACL(deps.Conversations, deps.Queue, deps.Sessions)
	agentACL := downstream.NewAgentACL(deps.Agents)
	providerACL := downstream.NewProviderACL(deps.Providers)
	publisher := downstream.NewPublisher(deps.Stream, deps.Logger)

	mgr := bizdel.New(&bizdel.Deps{
		Repo:             repo,
		Tx:               tx,
		Sessions:         convACL,
		Agents:           agentACL,
		Providers:        providerACL,
		Jobs:             deps.Jobs,
		Publisher:        publisher,
		Clock:            deps.Clock,
		IDs:              deps.IDs,
		DefaultWorkspace: deps.Paths.DefaultWorkspace,
		Logger:           deps.Logger,
	})
	convACL.RegisterHooks(mgr)

	uiSvc := service.NewDelegationService(mgr)
	toolSvc := service.NewDelegationToolService(mgr)

	return &Module{
		Service:       mgr,
		ConnectRoutes: []route.Connect{uiSvc.Route},
		ToolRoutes:    []route.Connect{toolSvc.Route},
		Recovery: lifecycle.Unit{
			Name:    "delegation-recovery",
			Service: lifecycle.StarterFunc(mgr.Recover),
		},
	}
}
