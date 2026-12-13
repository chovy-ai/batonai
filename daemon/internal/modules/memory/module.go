// Package memory self-assembles the per-agent persistent memory module.
package memory

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/memory"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/data/downstream"
	datamemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/data/memory"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure and downstream contracts required to assemble the memory module.
type Deps struct {
	Store         store.Store
	Memory        agentmemory.Service
	Agents        agentcontract.DefinitionService
	Conversations convcontract.Sessions
	Logger        *slog.Logger
}

// Module exposes the memory module's narrow contract and Connect routes.
type Module struct {
	Memory        contract.MemoryService
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
}

// New assembles the memory module's data, biz, and service layers and registers its conversation hooks.
func New(deps *Deps) *Module {
	memStore := datamemory.NewStore(deps.Memory)
	agentACL := downstream.NewAgentACL(deps.Agents)
	convACL := downstream.NewConversationACL(deps.Conversations, deps.Store)

	manager := bizmemory.New(memStore, convACL, agentACL, deps.Logger)
	convACL.RegisterHooks(manager)

	memSvc := service.NewMemoryService(manager)
	toolSvc := service.NewMemoryToolService(manager)

	return &Module{
		Memory:        manager,
		ConnectRoutes: []route.Connect{memSvc.Route},
		ToolRoutes:    []route.Connect{toolSvc.Route},
	}
}
