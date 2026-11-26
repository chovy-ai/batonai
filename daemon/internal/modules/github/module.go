// Package github self-assembles the zero-SQL GitHub integration module.
package github

import (
	"log/slog"

	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizauth "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/auth"
	bizghissue "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/ghissue"
	bizpr "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/pullrequest"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists infrastructure capabilities required by modules/github.
type Deps struct {
	GitHub    infragh.Service
	Worktrees worktree.Service
	Paths     home.Paths
	Stream    stream.Hub
	Logger    *slog.Logger
}

// Module exposes the GitHub module contracts and Connect RPC routes.
type Module struct {
	Auth          contract.AuthService
	Repos         contract.RepoService
	PullRequests  contract.PullRequestService
	Issues        contract.IssueService
	ConnectRoutes []route.Connect
}

// New assembles the GitHub module's data, biz, and service layers.
func New(deps *Deps) *Module {
	ghAdapter := runtime.NewGitHubAdapter(deps.GitHub)
	worktreeAdapter := runtime.NewWorktreeAdapter(deps.Worktrees, deps.Paths)
	publisher := runtime.NewStreamPublisher(deps.Stream, deps.Logger)

	authMgr := bizauth.NewManager(ghAdapter, publisher)
	repoMgr := bizrepo.NewManager(worktreeAdapter, ghAdapter)
	prMgr := bizpr.NewManager(ghAdapter)
	issueMgr := bizghissue.NewManager(ghAdapter)

	authSvc := service.NewAuthService(authMgr)
	repoSvc := service.NewRepoService(repoMgr)
	prSvc := service.NewPullRequestService(prMgr)
	issueSvc := service.NewIssueService(issueMgr)

	return &Module{
		Auth:         authMgr,
		Repos:        repoMgr,
		PullRequests: prMgr,
		Issues:       issueMgr,
		ConnectRoutes: []route.Connect{
			authSvc.Route,
			repoSvc.Route,
			prSvc.Route,
			issueSvc.Route,
		},
	}
}
