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
