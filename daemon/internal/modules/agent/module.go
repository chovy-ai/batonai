// Package agent self-assembles the agent definitions, skills, memory, and managed sessions module.
package agent

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
	datamemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/memory"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/storage"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure capabilities required to assemble the agent module.
type Deps struct {
	Store       store.Store
	Clock       clock.Clock
	IDs         idgen.Generator
	Files       filestore.Service
	Runtime     agentrun.Service
	Memory      agentmemory.Service
	Credentials credential.Service
	Listener    httpserver.Server
	Paths       home.Paths
	Stream      stream.Hub
	Logger      *slog.Logger
	Executable  string
	Tools       contract.ToolLaunch
}

// Module exposes the agent module's narrow contracts, Connect routes, and startup recovery unit.
type Module struct {
	Definitions   contract.DefinitionService
	Skills        contract.SkillService
	Memory        contract.MemoryService
	Sessions      contract.SessionService
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
	Unit          lifecycle.Unit
}

// New assembles the agent module's data, biz, and service layers and registers its runtime observer.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	agentRepo := persistence.NewAgentRepo(deps.Store)
	skillRepo := persistence.NewSkillRepo(deps.Store)
	sessionRepo := persistence.NewSessionRepo(deps.Store)
	memStore := datamemory.NewStore(deps.Memory)
	avatars := storage.NewAvatarStore(deps.Files)
	rtGateway := runtime.NewGateway(deps.Runtime, deps.Credentials, deps.Listener, deps.Paths, deps.Executable)
	rtGateway.ConfigureTools(&deps.Tools)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)

	definitions := definition.New(agentRepo, skillRepo, avatars, rtGateway, tx, deps.Clock, deps.IDs)
	skills := bizskill.New(skillRepo, rtGateway, tx, deps.Clock, deps.IDs)
	mem := bizmemory.New(memStore, deps.Credentials, sessionRepo, agentRepo, deps.Logger)
	sessions := bizsession.New(sessionRepo, agentRepo, skills, mem, rtGateway, publisher, tx, deps.Clock, deps.IDs, deps.Logger)

	deps.Runtime.Observe("agent", runtime.NewObserver(sessions))
	deps.Runtime.Prepare("agent", runtime.NewPreparer(rtGateway, sessions))

	agentSvc := service.NewAgentService(definitions)
	skillSvc := service.NewSkillService(skills, definitions)
	memSvc := service.NewMemoryService(mem)
	memToolSvc := service.NewMemoryToolService(mem)
	sessionSvc := service.NewSessionService(sessions)

	return &Module{
		Definitions: definitions,
		Skills:      skills,
		Memory:      mem,
		Sessions:    sessions,
		ConnectRoutes: []route.Connect{
			agentSvc.Route,
			skillSvc.Route,
			memSvc.Route,
			sessionSvc.Route,
		},
		ToolRoutes: []route.Connect{
			memToolSvc.Route,
		},
		Unit: lifecycle.Unit{
			Name:    "modules/agent",
			Service: lifecycle.StarterFunc(sessions.RecoverAll),
		},
	}
}
