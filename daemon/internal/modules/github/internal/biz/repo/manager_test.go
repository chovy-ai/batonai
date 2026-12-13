package repo

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

type stubProber struct {
	probe LocalProbe
	err   error
}

func (s *stubProber) ProbeLocalRepo(_ context.Context, _ string) (LocalProbe, error) {
	return s.probe, s.err
}

type stubRepoGateway struct {
	repo       contract.Repo
	labels     contract.LabelPage
	milestones contract.MilestonePage
	lastRef    contract.RepoRef
	lastStatus string
}

func (g *stubRepoGateway) GetRepo(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector) (contract.Repo, error) {
	g.lastRef = ref
	return g.repo, nil
}

func (g *stubRepoGateway) ListRepoLabels(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, _ contract.PageInput) (contract.LabelPage, error) {
	g.lastRef = ref
	return g.labels, nil
}

func (g *stubRepoGateway) ListRepoMilestones(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, status string, _ contract.PageInput) (contract.MilestonePage, error) {
	g.lastRef = ref
	g.lastStatus = status
	return g.milestones, nil
}

func (g *stubRepoGateway) GetRepoFileContent(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, gitRef, path string, _ int) (contract.RepoFileContent, error) {
	g.lastRef = ref
	return contract.RepoFileContent{Ref: gitRef, Path: path, Content: "hello"}, nil
}

func (g *stubRepoGateway) ListRepoBranches(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, _, _ string, _ int) (contract.BranchPage, error) {
	g.lastRef = ref
	return contract.BranchPage{}, nil
}

func (g *stubRepoGateway) ListRepoReviewers(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, _ int, _ string, _ int) (contract.ReviewerCandidatePage, error) {
	g.lastRef = ref
	return contract.ReviewerCandidatePage{}, nil
}

func (g *stubRepoGateway) ListRepoMentionables(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, _ string, _ int) (contract.UserPage, error) {
	g.lastRef = ref
	return contract.UserPage{}, nil
}

func (g *stubRepoGateway) SearchRepoReferences(_ context.Context, ref contract.RepoRef, _ contract.AccountSelector, _ string, _ int) (contract.ReferenceCandidatePage, error) {
	g.lastRef = ref
	return contract.ReferenceCandidatePage{}, nil
}

func TestParseGitRemoteURL(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		url  string
		ok   bool
		want contract.RepoRef
	}{
		{
			name: "scp github.com",
			url:  "git@github.com:chovy-ai/batonai.git",
			ok:   true,
			want: contract.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"},
		},
		{
			name: "https github.com without .git",
			url:  "https://github.com/chovy-ai/batonai",
			ok:   true,
			want: contract.RepoRef{Host: "github.com", Owner: "chovy-ai", Repo: "batonai"},
		},
		{
			name: "ssh ghes with port",
			url:  "ssh://git@GHE.Corp.Local:2222/platform/core.git",
			ok:   true,
			want: contract.RepoRef{Host: "ghe.corp.local", Owner: "platform", Repo: "core"},
		},
		{
			name: "invalid local path",
			url:  "/Users/me/repo.git",
			ok:   false,
		},
		{
			name: "too many path segments",
			url:  "https://github.com/org/sub/repo.git",
			ok:   false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, ok := ParseGitRemoteURL(tc.url)
			if ok != tc.ok {
				t.Fatalf("ParseGitRemoteURL(%q) ok=%v, want %v (got %+v)", tc.url, ok, tc.ok, got)
			}
			if ok && got != tc.want {
				t.Fatalf("ParseGitRemoteURL(%q) = %+v, want %+v", tc.url, got, tc.want)
			}
		})
	}
}

func TestResolveLocalRepoPriority(t *testing.T) {
	t.Parallel()

	mgr := NewManager(&stubProber{probe: LocalProbe{
		Path:          "/work/app",
		IsGitRepo:     true,
		GitRoot:       "/work/app",
		CurrentBranch: "codex/gh",
		Remotes: []LocalRemote{
			{Name: "fork", FetchURL: "git@github.com:me/app.git"},
			{Name: "origin", FetchURL: "https://github.com/team/app.git"},
			{Name: "upstream", FetchURL: "git@ghe.corp.com:org/app.git"},
		},
	}}, &stubRepoGateway{})

	res, err := mgr.ResolveLocalRepo(t.Context(), "/work/app")
	if err != nil {
		t.Fatalf("ResolveLocalRepo: %v", err)
	}
	if res.Primary == nil || res.Primary.Host != "ghe.corp.com" || res.Primary.Owner != "org" {
		t.Fatalf("expected upstream primary, got %+v", res.Primary)
	}
	if len(res.Candidates) != 3 || res.CurrentBranch != "codex/gh" {
		t.Fatalf("unexpected resolution: %+v", res)
	}
}

func TestRepoValidation(t *testing.T) {
	t.Parallel()

	gw := &stubRepoGateway{repo: contract.Repo{FullName: "org/app"}}
	mgr := NewManager(&stubProber{}, gw)

	if _, err := mgr.GetRepo(t.Context(), contract.RepoRef{Owner: "org"}, contract.AccountSelector{}); !errors.Is(err, contract.ErrInvalidRepoRef) {
		t.Fatalf("expected ErrInvalidRepoRef, got %v", err)
	}
	if _, err := mgr.ListRepoMilestones(t.Context(), contract.RepoRef{Owner: "org", Repo: "app"}, contract.AccountSelector{}, "weird", contract.PageInput{}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for bad status, got %v", err)
	}
	if _, err := mgr.GetRepo(t.Context(), contract.RepoRef{Owner: " org ", Repo: "app.git"}, contract.AccountSelector{}); err != nil {
		t.Fatalf("GetRepo normalized: %v", err)
	}
	if gw.lastRef != (contract.RepoRef{Host: "github.com", Owner: "org", Repo: "app"}) {
		t.Fatalf("expected normalized RepoRef, got %+v", gw.lastRef)
	}
}
