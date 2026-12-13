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

// GetGitHubRepoFileContent fetches one file at a specific Git ref for diff context or large files.
func (s *RepoService) GetGitHubRepoFileContent(ctx context.Context, req *connect.Request[v1.GetGitHubRepoFileContentRequest]) (*connect.Response[v1.GetGitHubRepoFileContentResponse], error) {
	msg := req.Msg
	file, err := s.repos.GetRepoFileContent(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetRef(), msg.GetPath(), int(msg.GetMaxBytes()))
	return reply.Of(ctx, &v1.GetGitHubRepoFileContentResponse{
		Data: &v1.GetGitHubRepoFileContentData{
			File: &v1.GitHubRepoFileContent{
				Path:      file.Path,
				Ref:       file.Ref,
				Content:   file.Content,
				IsBinary:  file.IsBinary,
				Truncated: file.Truncated,
				ByteSize:  file.ByteSize,
			},
		},
	}, err), nil
}

// ListGitHubRepoBranches lists branches on a GitHub repository.
func (s *RepoService) ListGitHubRepoBranches(ctx context.Context, req *connect.Request[v1.ListGitHubRepoBranchesRequest]) (*connect.Response[v1.ListGitHubRepoBranchesResponse], error) {
	msg := req.Msg
	page, err := s.repos.ListRepoBranches(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetQuery(), msg.GetCursor(), int(msg.GetLimit()))
	branches := make([]*v1.GitHubBranch, 0, len(page.Branches))
	for _, b := range page.Branches {
		branches = append(branches, &v1.GitHubBranch{
			Name:        b.Name,
			HeadSha:     b.HeadSHA,
			IsDefault:   b.IsDefault,
			IsProtected: b.IsProtected,
		})
	}
	return reply.Of(ctx, &v1.ListGitHubRepoBranchesResponse{
		Data: &v1.ListGitHubRepoBranchesData{
			Branches: branches,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubRepoReviewers lists assignable reviewer candidates for a repository or pull request.
func (s *RepoService) ListGitHubRepoReviewers(ctx context.Context, req *connect.Request[v1.ListGitHubRepoReviewersRequest]) (*connect.Response[v1.ListGitHubRepoReviewersResponse], error) {
	msg := req.Msg
	page, err := s.repos.ListRepoReviewers(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetPrNumber()), msg.GetQuery(), int(msg.GetLimit()))
	candidates := make([]*v1.GitHubReviewerCandidate, 0, len(page.Candidates))
	for _, c := range page.Candidates {
		candidates = append(candidates, &v1.GitHubReviewerCandidate{
			Kind:             c.Kind,
			Login:            c.Login,
			DisplayName:      c.DisplayName,
			AvatarUrl:        c.AvatarURL,
			AlreadyRequested: c.AlreadyRequested,
		})
	}
	return reply.Of(ctx, &v1.ListGitHubRepoReviewersResponse{
		Data: &v1.ListGitHubRepoReviewersData{
			Candidates: candidates,
			PageInfo:   pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// ListGitHubRepoMentionables lists mentionable users on a GitHub repository.
func (s *RepoService) ListGitHubRepoMentionables(ctx context.Context, req *connect.Request[v1.ListGitHubRepoMentionablesRequest]) (*connect.Response[v1.ListGitHubRepoMentionablesResponse], error) {
	msg := req.Msg
	page, err := s.repos.ListRepoMentionables(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetQuery(), int(msg.GetLimit()))
	return reply.Of(ctx, &v1.ListGitHubRepoMentionablesResponse{
		Data: &v1.ListGitHubRepoMentionablesData{
			Users:    usersToProto(page.Users),
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// SearchGitHubRepoReferences searches issues and pull requests in a repository for `#` completion.
func (s *RepoService) SearchGitHubRepoReferences(ctx context.Context, req *connect.Request[v1.SearchGitHubRepoReferencesRequest]) (*connect.Response[v1.SearchGitHubRepoReferencesResponse], error) {
	msg := req.Msg
	page, err := s.repos.SearchRepoReferences(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetQuery(), int(msg.GetLimit()))
	candidates := make([]*v1.GitHubReferenceCandidate, 0, len(page.Candidates))
	for _, c := range page.Candidates {
		candidates = append(candidates, &v1.GitHubReferenceCandidate{
			Kind:   c.Kind,
			Number: clampInt32(c.Number),
			Title:  c.Title,
			Status: c.Status,
		})
	}
	return reply.Of(ctx, &v1.SearchGitHubRepoReferencesResponse{
		Data: &v1.SearchGitHubRepoReferencesData{
			Candidates: candidates,
			PageInfo:   pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}
