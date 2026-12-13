package repo

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

// LocalRemote is one git remote discovered from a local repository.
type LocalRemote struct {
	Name     string
	FetchURL string
	PushURL  string
}

// LocalProbe summarizes local git inspection results needed to resolve GitHub repositories.
type LocalProbe struct {
	Path          string
	IsGitRepo     bool
	GitRoot       string
	CurrentBranch string
	Remotes       []LocalRemote
}

// LocalRepoProber probes a local directory for Git root, branch, and remotes.
type LocalRepoProber interface {
	ProbeLocalRepo(ctx context.Context, rawPath string) (LocalProbe, error)
}

// Gateway calls the underlying GitHub repository APIs.
type Gateway interface {
	GetRepo(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector) (contract.Repo, error)
	ListRepoLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, page contract.PageInput) (contract.LabelPage, error)
	ListRepoMilestones(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, status string, page contract.PageInput) (contract.MilestonePage, error)
	GetRepoFileContent(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, gitRef, path string, maxBytes int) (contract.RepoFileContent, error)
	ListRepoBranches(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query, cursor string, limit int) (contract.BranchPage, error)
	ListRepoReviewers(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, prNumber int, query string, limit int) (contract.ReviewerCandidatePage, error)
	ListRepoMentionables(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query string, limit int) (contract.UserPage, error)
	SearchRepoReferences(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query string, limit int) (contract.ReferenceCandidatePage, error)
}

// Manager implements contract.RepoService.
type Manager struct {
	prober  LocalRepoProber
	gateway Gateway
}

var _ contract.RepoService = (*Manager)(nil)

// NewManager constructs a repository Manager.
func NewManager(prober LocalRepoProber, gateway Gateway) *Manager {
	return &Manager{prober: prober, gateway: gateway}
}

// ResolveLocalRepo inspects a local path and resolves GitHub repository candidates from its Git remotes.
func (m *Manager) ResolveLocalRepo(ctx context.Context, rawPath string) (contract.LocalRepoResolution, error) {
	if strings.TrimSpace(rawPath) == "" {
		return contract.LocalRepoResolution{}, fmt.Errorf("%w: path is required", contract.ErrInvalidInput)
	}
	probe, err := m.prober.ProbeLocalRepo(ctx, rawPath)
	if err != nil {
		return contract.LocalRepoResolution{}, fmt.Errorf("probe local repo: %w", err)
	}
	res := contract.LocalRepoResolution{
		Path:          probe.Path,
		GitRoot:       probe.GitRoot,
		CurrentBranch: probe.CurrentBranch,
	}
	if !probe.IsGitRepo {
		return res, nil
	}
	candidates := collectRemoteCandidates(probe.Remotes)
	res.Candidates = candidates
	res.Primary = selectPrimaryRepo(candidates)
	return res, nil
}

// GetRepo fetches metadata for a GitHub repository.
func (m *Manager) GetRepo(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector) (contract.Repo, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.Repo{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetRepo(ctx, norm, acct)
	if err != nil {
		return contract.Repo{}, fmt.Errorf("get repo: %w", err)
	}
	return out, nil
}

// ListRepoLabels lists labels configured on a GitHub repository.
func (m *Manager) ListRepoLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, page contract.PageInput) (contract.LabelPage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.LabelPage{}, err
	}
	if err := ValidatePageInput(page); err != nil {
		return contract.LabelPage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListRepoLabels(ctx, norm, acct, page)
	if err != nil {
		return contract.LabelPage{}, fmt.Errorf("list repo labels: %w", err)
	}
	return out, nil
}

// ListRepoMilestones lists milestones configured on a GitHub repository.
func (m *Manager) ListRepoMilestones(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, status string, page contract.PageInput) (contract.MilestonePage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.MilestonePage{}, err
	}
	if err := ValidatePageInput(page); err != nil {
		return contract.MilestonePage{}, err
	}
	status = strings.ToLower(strings.TrimSpace(status))
	switch status {
	case "", "open", "closed", "all":
	default:
		return contract.MilestonePage{}, fmt.Errorf("%w: invalid milestone status %q", contract.ErrInvalidInput, status)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListRepoMilestones(ctx, norm, acct, status, page)
	if err != nil {
		return contract.MilestonePage{}, fmt.Errorf("list repo milestones: %w", err)
	}
	return out, nil
}

// GetRepoFileContent fetches one file at a specific commit SHA or branch ref.
func (m *Manager) GetRepoFileContent(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, gitRef, path string, maxBytes int) (contract.RepoFileContent, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.RepoFileContent{}, err
	}
	gitRef = strings.TrimSpace(gitRef)
	path = strings.TrimSpace(path)
	if gitRef == "" || path == "" {
		return contract.RepoFileContent{}, fmt.Errorf("%w: ref and path are required", contract.ErrInvalidInput)
	}
	if maxBytes < 0 {
		return contract.RepoFileContent{}, fmt.Errorf("%w: max_bytes must be >= 0", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetRepoFileContent(ctx, norm, acct, gitRef, path, maxBytes)
	if err != nil {
		return contract.RepoFileContent{}, fmt.Errorf("get repo file content: %w", err)
	}
	return out, nil
}

// ListRepoBranches lists branches on a GitHub repository.
func (m *Manager) ListRepoBranches(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query, cursor string, limit int) (contract.BranchPage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.BranchPage{}, err
	}
	if limit < 0 || limit > 100 {
		return contract.BranchPage{}, fmt.Errorf("%w: limit must be in [0, 100]", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListRepoBranches(ctx, norm, acct, strings.TrimSpace(query), strings.TrimSpace(cursor), limit)
	if err != nil {
		return contract.BranchPage{}, fmt.Errorf("list repo branches: %w", err)
	}
	return out, nil
}

// ListRepoReviewers lists assignable reviewer candidates for a repository or pull request.
func (m *Manager) ListRepoReviewers(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, prNumber int, query string, limit int) (contract.ReviewerCandidatePage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.ReviewerCandidatePage{}, err
	}
	if prNumber < 0 {
		return contract.ReviewerCandidatePage{}, fmt.Errorf("%w: pr_number must be >= 0", contract.ErrInvalidInput)
	}
	if limit < 0 || limit > 100 {
		return contract.ReviewerCandidatePage{}, fmt.Errorf("%w: limit must be in [0, 100]", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListRepoReviewers(ctx, norm, acct, prNumber, strings.TrimSpace(query), limit)
	if err != nil {
		return contract.ReviewerCandidatePage{}, fmt.Errorf("list repo reviewers: %w", err)
	}
	return out, nil
}

// ListRepoMentionables lists mentionable users on a repository.
func (m *Manager) ListRepoMentionables(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query string, limit int) (contract.UserPage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.UserPage{}, err
	}
	if limit < 0 || limit > 50 {
		return contract.UserPage{}, fmt.Errorf("%w: limit must be in [0, 50]", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListRepoMentionables(ctx, norm, acct, strings.TrimSpace(query), limit)
	if err != nil {
		return contract.UserPage{}, fmt.Errorf("list repo mentionables: %w", err)
	}
	return out, nil
}

// SearchRepoReferences searches issues and pull requests in a repository for `#` completion.
func (m *Manager) SearchRepoReferences(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, query string, limit int) (contract.ReferenceCandidatePage, error) {
	norm, err := ValidateRepoRef(ref)
	if err != nil {
		return contract.ReferenceCandidatePage{}, err
	}
	if limit < 0 || limit > 50 {
		return contract.ReferenceCandidatePage{}, fmt.Errorf("%w: limit must be in [0, 50]", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SearchRepoReferences(ctx, norm, acct, strings.TrimSpace(query), limit)
	if err != nil {
		return contract.ReferenceCandidatePage{}, fmt.Errorf("search repo references: %w", err)
	}
	return out, nil
}

func collectRemoteCandidates(remotes []LocalRemote) []contract.RemoteCandidate {
	candidates := make([]contract.RemoteCandidate, 0, len(remotes))
	for _, r := range remotes {
		rawURL := strings.TrimSpace(r.FetchURL)
		if rawURL == "" {
			rawURL = strings.TrimSpace(r.PushURL)
		}
		ref, ok := ParseGitRemoteURL(rawURL)
		if !ok {
			continue
		}
		candidates = append(candidates, contract.RemoteCandidate{
			RemoteName: r.Name,
			RemoteURL:  rawURL,
			Repo:       ref,
		})
	}
	return candidates
}

func selectPrimaryRepo(candidates []contract.RemoteCandidate) *contract.RepoRef {
	if len(candidates) == 0 {
		return nil
	}
	for _, preferred := range []string{"upstream", "origin"} {
		for i := range candidates {
			if candidates[i].RemoteName == preferred {
				ref := candidates[i].Repo
				return &ref
			}
		}
	}
	ref := candidates[0].Repo
	return &ref
}
