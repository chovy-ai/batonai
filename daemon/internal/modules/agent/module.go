// Package agent self-assembles the agent definitions, skills, and launch hooks module.
package agent

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/launch"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/data/storage"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/service"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure and downstream capabilities required to assemble the agent module.
type Deps struct {
	Store         store.Store
	Clock         clock.Clock
	IDs           idgen.Generator
	Files         filestore.Service
	Runtime       agentrun.Service
	Paths         home.Paths
	Conversations convcontract.Sessions
	Logger        *slog.Logger
}

// Module exposes the agent module's narrow contracts and Connect routes.
type Module struct {
	Definitions   contract.DefinitionService
	Skills        contract.SkillService
	ConnectRoutes []route.Connect
}

// New assembles the agent module's data, biz, and service layers and registers its conversation hooks.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	agentRepo := persistence.NewAgentRepo(deps.Store)
	skillRepo := persistence.NewSkillRepo(deps.Store)
	avatars := storage.NewAvatarStore(deps.Files)
	rtAdapter := runtime.NewAdapter(deps.Runtime)
	convACL := downstream.NewConversationACL(deps.Conversations)

	definitions := definition.New(agentRepo, skillRepo, avatars, rtAdapter, convACL, tx, deps.Clock, deps.IDs, deps.Logger)
	skills := bizskill.New(skillRepo, rtAdapter, tx, deps.Clock, deps.IDs)
	launchProvider := launch.New(agentRepo, skillRepo, deps.Paths.Data())
	convACL.RegisterHooks(launchProvider)

	agentSvc := service.NewAgentService(definitions)
	skillSvc := service.NewSkillService(skills, definitions)

	return &Module{
		Definitions: definitions,
		Skills:      skills,
		ConnectRoutes: []route.Connect{
			agentSvc.Route,
			skillSvc.Route,
		},
	}
}
