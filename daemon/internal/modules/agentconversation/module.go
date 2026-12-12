// Package agentconversation self-assembles the local agent conversations, queue, branching, delegation, workspace, and import module.
package agentconversation

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/branch"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/importer"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/workspace"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/workspacefs"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/service"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the infrastructure capabilities required to assemble the agentconversation module.
type Deps struct {
	Store       store.Store
	Clock       clock.Clock
	IDs         idgen.Generator
	Runtime     agentrun.Service
	Memory      memorycontract.SessionService
	Stream      stream.Hub
	Logger      *slog.Logger
	Paths       home.Paths
	Credentials credential.Service
	Listener    httpserver.Server
	Executable  string
	Tools       contract.ToolLaunch
}

// Module exposes the agentconversation module's narrow contracts, Connect routes, and startup recovery unit.
type Module struct {
	Conversations contract.ConversationService
	Queue         contract.QueueService
	Branches      contract.BranchService
	Workspace     contract.WorkspaceService
	Importer      contract.ImporterService
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
	Unit          lifecycle.Unit
}

// New assembles the agentconversation module's data, biz, and service layers and registers its runtime observer.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	convRepo := persistence.NewConversationRepo(deps.Store)
	wsRepo := persistence.NewWorkspaceRepo(deps.Store)
	histRepo := persistence.NewHistoryRepo(deps.Store)

	rtGateway := runtime.NewGateway(deps.Runtime, deps.Credentials, deps.Listener, deps.Executable)
	rtGateway.ConfigureTools(&deps.Tools)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)
	localFS := workspacefs.New(deps.Paths)

	conversations := conversation.New(convRepo, rtGateway, publisher, tx, deps.Clock, deps.IDs, deps.Logger)
	submissionQueue := queue.New(conversations, rtGateway, tx)
	if deps.Memory != nil {
		memACL := downstream.NewMemoryACL(deps.Memory, deps.Logger)
		submissionQueue.SetMemory(memACL)
		conversations.BeforeDelete(func(ctx context.Context, sessionID string) error {
			tx.AfterCommit(ctx, func(post context.Context) {
				memACL.DeleteSession(post, sessionID)
			})
			return nil
		})
	}
	branches := branch.New(conversations, convRepo, submissionQueue, histRepo, rtGateway, tx, deps.Clock)
	explorer := workspace.NewExplorer(conversations, wsRepo, localFS, tx, deps.IDs)
	projects := workspace.NewProjectCatalog(wsRepo, localFS, localFS, conversations, explorer, tx, deps.Clock, deps.IDs)
	historyImporter := importer.New(conversations, convRepo, histRepo, rtGateway, deps.Clock, deps.Logger)

	conversations.SetCollaborators(projects, submissionQueue)
	deps.Runtime.Observe(conversation.OwnerKind, runtime.NewObserver(submissionQueue))
	deps.Runtime.Prepare(conversation.OwnerKind, runtime.NewPreparer(rtGateway, submissionQueue))

	convSvc := service.NewConversationService(conversations, submissionQueue, branches, projects, historyImporter)

	return &Module{
		Conversations: conversations,
		Queue:         submissionQueue,
		Branches:      branches,
		Workspace:     projects,
		Importer:      historyImporter,
		ConnectRoutes: []route.Connect{
			convSvc.Route,
		},

		Unit: lifecycle.Unit{
			Name:    "modules/agentconversation",
			Service: lifecycle.StarterFunc(submissionQueue.RecoverAll),
		},
	}
}
