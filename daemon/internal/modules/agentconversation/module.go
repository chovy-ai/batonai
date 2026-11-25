// Package agentconversation self-assembles the local agent conversations, queue, branching, delegation, workspace, and import module.
package agentconversation

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/branch"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/importer"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/workspace"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/workspacefs"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/service"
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
	Files       filestore.Service
	Stream      stream.Hub
	Logger      *slog.Logger
	Paths       home.Paths
	Credentials credential.Service
	Listener    httpserver.Server
	Executable  string
}

// Module exposes the agentconversation module's narrow contracts, Connect routes, and startup recovery unit.
type Module struct {
	Conversations contract.ConversationService
	Queue         contract.QueueService
	Branches      contract.BranchService
	Delegations   contract.DelegationService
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
	subRepo := persistence.NewSubmissionRepo(deps.Store)
	wsRepo := persistence.NewWorkspaceRepo(deps.Store)
	histRepo := persistence.NewHistoryRepo(deps.Store)

	rtGateway := runtime.NewGateway(deps.Runtime, deps.Credentials, deps.Listener, deps.Executable)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)
	files := runtime.NewFileStore(deps.Files)
	localFS := workspacefs.New(deps.Paths)

	conversations := conversation.New(convRepo, rtGateway, publisher, files, tx, deps.Clock, deps.IDs, deps.Logger)
	submissionQueue := queue.New(conversations, convRepo, subRepo, rtGateway, files, tx)
	delegations := delegation.New(conversations, convRepo, rtGateway, files, publisher, tx, deps.Credentials, submissionQueue, deps.Logger)
	branches := branch.New(conversations, convRepo, submissionQueue, histRepo, rtGateway, tx, deps.Clock)
	explorer := workspace.NewExplorer(conversations, wsRepo, localFS, tx, deps.IDs)
	projects := workspace.NewProjectCatalog(wsRepo, localFS, localFS, conversations, explorer, tx, deps.Clock, deps.IDs)
	historyImporter := importer.New(conversations, convRepo, histRepo, rtGateway, deps.Clock, deps.Logger)

	conversations.SetCollaborators(projects, submissionQueue, delegations)
	submissionQueue.SetDelegationWaker(delegations)
	deps.Runtime.Observe(conversation.OwnerKind, runtime.NewObserver(submissionQueue))

	convSvc := service.NewConversationService(conversations, submissionQueue, branches, projects, historyImporter)
	delegationToolSvc := service.NewDelegationToolService(delegations)

	return &Module{
		Conversations: conversations,
		Queue:         submissionQueue,
		Branches:      branches,
		Delegations:   delegations,
		Workspace:     projects,
		Importer:      historyImporter,
		ConnectRoutes: []route.Connect{
			convSvc.Route,
		},
		ToolRoutes: []route.Connect{
			delegationToolSvc.Route,
		},
		Unit: lifecycle.Unit{
			Name:    "modules/agentconversation",
			Service: lifecycle.StarterFunc(submissionQueue.RecoverAll),
		},
	}
}
