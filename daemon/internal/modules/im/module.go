// Package im self-assembles the external IM bot management and chat-to-agent bridge module.
package im

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	infraim "github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists infrastructure and downstream contracts required to assemble modules/im.
type Deps struct {
	Store         store.Store
	Clock         clock.Clock
	IDs           idgen.Generator
	Sealer        credential.Sealer
	Runtime       infraim.Runtime
	Jobs          asyncjobqueue.Service
	Files         filestore.Service
	Stream        stream.Hub
	AgentDefs     agentcontract.DefinitionService
	AgentSessions agentcontract.SessionService
	Logger        *slog.Logger
}

// Module exposes the IM service contract, Connect routes, and startup recovery unit.
type Module struct {
	Service       contract.Service
	ConnectRoutes []route.Connect
	Unit          lifecycle.Unit
}

// New assembles modules/im and registers its agent session event observer.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	botRepo := persistence.NewBotRepo(deps.Store)
	bridgeRepo := persistence.NewBridgeRepo(deps.Store)
	agentACL := downstream.NewAgentACL(deps.AgentDefs, deps.AgentSessions)
	fileACL := downstream.NewFileACL(deps.Files)
	rtGateway := runtime.NewGateway(deps.Runtime)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)

	botMgr := bizbot.New(botRepo, agentACL, deps.Sealer, rtGateway, publisher, tx, deps.Clock, deps.IDs, deps.Logger)
	br := bizbridge.New(bridgeRepo, botMgr, agentACL, fileACL, rtGateway, deps.Jobs, publisher, tx, deps.Clock, deps.IDs, deps.Logger)

	botMgr.SetBindingResetHook(br.OnBindingReset)
	rtGateway.SetSink(runtime.NewBotSinkBridge(botMgr.OnBotStatus, br.OnInboundMessage, br.OnInboundAction))
	agentACL.ObserveEvents(br.OnSessionEvents)

	rpcSvc := service.NewIMService(botMgr)

	return &Module{
		Service: botMgr,
		ConnectRoutes: []route.Connect{
			rpcSvc.Route,
		},
		Unit: lifecycle.Unit{
			Name:    "modules/im",
			Service: lifecycle.StarterFunc(br.RecoverAll),
		},
	}
}
