// Package project self-assembles the independent task-board projects module.
package project

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/biz/project"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists infrastructure and downstream module contracts required by modules/project.
type Deps struct {
	Store     store.Store
	Clock     clock.Clock
	IDs       idgen.Generator
	Agents    agentcontract.DefinitionService
	Worktrees worktree.Service
	Paths     home.Paths
	Stream    stream.Hub
	Logger    *slog.Logger
}

// Module exposes the project service contract and Connect routes.
type Module struct {
	Service       contract.Service
	ConnectRoutes []route.Connect
}

// New assembles the project module's data, biz, and service layers.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	repo := persistence.NewProjectRepo(deps.Store)
	agentACL := downstream.NewAgentACL(deps.Agents)
	prober := runtime.NewProber(deps.Worktrees, deps.Paths)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)

	manager := bizproject.New(repo, agentACL, prober, publisher, tx, deps.Clock, deps.IDs)
	rpcSvc := service.NewProjectService(manager)

	return &Module{
		Service: manager,
		ConnectRoutes: []route.Connect{
			rpcSvc.Route,
		},
	}
}
