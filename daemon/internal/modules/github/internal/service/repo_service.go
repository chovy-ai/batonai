package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// RepoService serves Connect RPCs for GitHub repository resolution and metadata.
type RepoService struct {
	repos contract.RepoService
}

var _ daemonv1connect.GitHubRepoServiceHandler = (*RepoService)(nil)

// NewRepoService constructs a GitHubRepoService Connect handler.
func NewRepoService(repos contract.RepoService) *RepoService {
	return &RepoService{repos: repos}
}

// Route mounts GitHubRepoService on the Connect mux.
func (s *RepoService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewGitHubRepoServiceHandler(s, opts...)
}

// ResolveLocalGitHubRepo resolves local Git remotes into GitHub repository references.
func (s *RepoService) ResolveLocalGitHubRepo(ctx context.Context, req *connect.Request[v1.ResolveLocalGitHubRepoRequest]) (*connect.Response[v1.ResolveLocalGitHubRepoResponse], error) {
	res, err := s.repos.ResolveLocalRepo(ctx, req.Msg.GetPath())
	candidates := make([]*v1.GitHubRemoteCandidate, 0, len(res.Candidates))
	for i := range res.Candidates {
		c := &res.Candidates[i]
		candidates = append(candidates, &v1.GitHubRemoteCandidate{
			RemoteName: c.RemoteName,
			RemoteUrl:  c.RemoteURL,
			Repo:       repoRefToProto(&c.Repo),
		})
	}
	return reply.Of(ctx, &v1.ResolveLocalGitHubRepoResponse{
		Data: &v1.ResolveLocalGitHubRepoData{
			Resolution: &v1.LocalGitHubRepoResolution{
				Path:          res.Path,
				GitRoot:       res.GitRoot,
				CurrentBranch: res.CurrentBranch,
				Primary:       repoRefToProto(res.Primary),
				Candidates:    candidates,
			},
		},
	}, err), nil
}

// GetGitHubRepo fetches metadata for a GitHub repository.
func (s *RepoService) GetGitHubRepo(ctx context.Context, req *connect.Request[v1.GetGitHubRepoRequest]) (*connect.Response[v1.GetGitHubRepoResponse], error) {
	msg := req.Msg
	repo, err := s.repos.GetRepo(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()))
	return reply.Of(ctx, &v1.GetGitHubRepoResponse{
		Data: &v1.GetGitHubRepoData{Repo: repoToProto(&repo)},
	}, err), nil
}

// ListGitHubRepoLabels lists labels configured on a GitHub repository.
func (s *RepoService) ListGitHubRepoLabels(ctx context.Context, req *connect.Request[v1.ListGitHubRepoLabelsRequest]) (*connect.Response[v1.ListGitHubRepoLabelsResponse], error) {
	msg := req.Msg
	page, err := s.repos.ListRepoLabels(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), pageInputFromProto(msg.GetPage()))
	return reply.Of(ctx, &v1.ListGitHubRepoLabelsResponse{
		Data: &v1.ListGitHubRepoLabelsData{
			Labels:   labelsToProto(page.Labels),
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubRepoMilestones lists milestones configured on a GitHub repository.
func (s *RepoService) ListGitHubRepoMilestones(ctx context.Context, req *connect.Request[v1.ListGitHubRepoMilestonesRequest]) (*connect.Response[v1.ListGitHubRepoMilestonesResponse], error) {
	msg := req.Msg
	page, err := s.repos.ListRepoMilestones(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetStatus(), pageInputFromProto(msg.GetPage()))
	milestones := make([]*v1.GitHubMilestone, 0, len(page.Milestones))
	for i := range page.Milestones {
		milestones = append(milestones, milestoneToProto(&page.Milestones[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubRepoMilestonesResponse{
		Data: &v1.ListGitHubRepoMilestonesData{
			Milestones: milestones,
			PageInfo:   pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}
