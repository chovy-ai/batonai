// Package memory self-assembles the local memory stores, attachment/injection, memory_mark MCP,
// usage tracking, and nightly dreaming module.
package memory

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizdreaming "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/dreaming"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/data/fsstore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure capabilities required to assemble modules/memory.
type Deps struct {
	Paths     home.Paths
	Runtime   agentrun.Service
	Jobs      asyncjobqueue.Service
	Scheduler scheduler.Service
	Clock     clock.Clock
	IDs       idgen.Generator
	Logger    *slog.Logger
}

// Module exposes the memory module's narrow contracts and Connect/Tool routes.
type Module struct {
	Sessions      contract.SessionService
	Browse        contract.BrowseService
	Tools         contract.ToolService
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
}

// New assembles modules/memory, registers usage observation, dreaming runtime observer, and daily schedule.
func New(deps *Deps) *Module {
	fs := fsstore.New(deps.Paths)
	rtGateway := runtime.NewGateway(deps.Runtime, deps.Logger)
	storeMgr := bizstore.New(fs, fsstore.GitRemoteResolver{}, rtGateway, deps.Clock, deps.Logger)
	dreamMgr := bizdreaming.New(fs, rtGateway, rtGateway, deps.Jobs, deps.Clock, deps.IDs, deps.Logger)
	storeMgr.SetDreamingTrigger(dreamMgr)

	if deps.Runtime != nil {
		deps.Runtime.Observe(runtime.DreamingOwnerKind, rtGateway)
		deps.Runtime.ObserveCommitted(runtime.ObserveUsage(storeMgr))
	}
	if deps.Scheduler != nil {
		deps.Scheduler.RegisterDaily("memory-dreaming", dreamMgr.ScheduleHour, dreamMgr.CheckAll)
	}

	memSvc := service.NewMemoryService(storeMgr)
	toolSvc := service.NewMemoryToolService(storeMgr)

	return &Module{
		Sessions:      storeMgr,
		Browse:        storeMgr,
		Tools:         storeMgr,
		ConnectRoutes: []route.Connect{memSvc.Route},
		ToolRoutes:    []route.Connect{toolSvc.Route},
	}
}
