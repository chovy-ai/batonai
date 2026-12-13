// Package issue self-assembles the task-board projects, issues, labels, comments, execution engine, and Issue MCP module.
package issue

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/project"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/data/downstream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/data/storage"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/service"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists infrastructure and downstream module contracts required to assemble modules/issue.
type Deps struct {
	Store       store.Store
	Clock       clock.Clock
	IDs         idgen.Generator
	Files       filestore.Service
	Runtime     agentrun.Service
	Credentials credential.Service
	Listener    httpserver.Server
	Worktrees   worktree.Service
	Jobs        asyncjobqueue.Service
	Paths       home.Paths
	Stream      stream.Hub
	Logger      *slog.Logger
	Executable  string

	AgentDefs   agentcontract.DefinitionService
	AgentSkills agentcontract.SkillService
	Memory      memorycontract.SessionService
}

// Module exposes task-board project and issue contracts, Connect routes, ToolRoutes, and startup units.
type Module struct {
	Projects      contract.ProjectService
	Issues        contract.IssueService
	Comments      contract.CommentService
	Tasks         contract.TaskService
	Tools         contract.ToolService
	ConnectRoutes []route.Connect
	ToolRoutes    []route.Connect
	RecoverUnit   lifecycle.Unit
	DispatchUnit  lifecycle.Unit
}

// New assembles the issue module's data, biz, and service layers and registers its hooks and observer.
func New(deps *Deps) *Module {
	tx := persistence.NewTx(deps.Store)
	projectRepo := persistence.NewProjectRepo(deps.Store)
	issueRepo := persistence.NewIssueRepo(deps.Store)
	commentRepo := persistence.NewCommentRepo(deps.Store)
	taskRepo := persistence.NewTaskRepo(deps.Store, issueRepo, commentRepo)

	agentACL := downstream.NewAgentACL(deps.AgentDefs, deps.AgentSkills, deps.Memory)
	prober := runtime.NewProber(deps.Worktrees, deps.Paths)
	fileStore := storage.NewFileStore(deps.Files)
	pathValidator := storage.NewPathValidator(deps.Paths)
	wtAdapter := runtime.NewWorktreeAdapter(deps.Worktrees, deps.Paths)
	rtGateway := runtime.NewGateway(deps.Runtime, deps.Credentials, deps.Listener, deps.Paths, deps.Executable)
	publisher := runtime.NewPublisher(deps.Stream, deps.Logger)

	projectMgr := bizproject.New(projectRepo, agentACL, prober, publisher, tx, deps.Clock, deps.IDs)
	projectACL := downstream.NewProjectACL(projectMgr)

	labels := label.New(issueRepo, projectACL, tx, deps.Clock, deps.IDs)
	boardMgr := board.New(issueRepo, labels, projectACL, agentACL, pathValidator, fileStore, publisher, tx, deps.Clock, deps.IDs)
	commentMgr := comment.New(commentRepo, pathValidator, fileStore, publisher, tx, deps.Clock, deps.IDs)
	engine := execution.New(taskRepo, agentACL, projectACL, wtAdapter, rtGateway, fileStore, deps.Jobs, publisher, tx, deps.Clock, deps.IDs, deps.Logger)

	boardMgr.SetExecutionHooks(engine)
	commentMgr.SetExecutionTrigger(engine)
	engine.SetPorts(boardMgr, commentMgr)

	projectMgr.OnProjectDelete(boardMgr.HandleProjectDeleted)
	if deps.Runtime != nil {
		deps.Runtime.Observe("issue", runtime.NewObserver(engine))
	}

	projectSvc := service.NewProjectService(projectMgr)
	issueSvc := service.NewIssueService(boardMgr)
	commentSvc := service.NewCommentService(commentMgr)
	taskSvc := service.NewTaskService(engine)
	toolSvc := service.NewIssueToolService(engine)

	return &Module{
		Projects: projectMgr,
		Issues:   boardMgr,
		Comments: commentMgr,
		Tasks:    engine,
		Tools:    engine,
		ConnectRoutes: []route.Connect{
			projectSvc.Route,
			issueSvc.Route,
			commentSvc.Route,
			taskSvc.Route,
		},
		ToolRoutes: []route.Connect{
			toolSvc.Route,
		},
		RecoverUnit: lifecycle.Unit{
			Name:    "modules/issue-recover",
			Service: lifecycle.StarterFunc(engine.RecoverAll),
		},
		DispatchUnit: lifecycle.Unit{
			Name:    "modules/issue-dispatch",
			Service: lifecycle.StarterFunc(engine.DispatchQueued),
		},
	}
}
