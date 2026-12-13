package pullrequest

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

type stubPRGateway struct {
	listResult contract.PullRequestPage
	lastFilter contract.ListPRFilter
	lastMerge  contract.MergePRInput
}

func (g *stubPRGateway) ListPullRequests(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, filter *contract.ListPRFilter) (contract.PullRequestPage, error) {
	g.lastFilter = *filter
	return g.listResult, nil
}

func (g *stubPRGateway) SearchPullRequests(_ context.Context, _ contract.AccountSelector, _ *contract.SearchPRInput) (contract.PullRequestPage, error) {
	return g.listResult, nil
}

func (g *stubPRGateway) ListPRViewedFiles(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string, _ int) (contract.PRViewedFilesPage, error) {
	return contract.PRViewedFilesPage{}, nil
}

func (g *stubPRGateway) ListPRTimeline(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string, _ int) (contract.PRTimelinePage, error) {
	return contract.PRTimelinePage{}, nil
}

func (g *stubPRGateway) UpdatePRReviewComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, ref, body string) (contract.PRThreadComment, error) {
	return contract.PRThreadComment{NativeRef: ref, Body: body}, nil
}

func (g *stubPRGateway) DeletePRReviewComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ string) error {
	return nil
}

func (g *stubPRGateway) SetPRFilesViewed(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, updates []contract.PRFileViewedUpdate) ([]contract.PRFileViewedState, error) {
	out := make([]contract.PRFileViewedState, 0, len(updates))
	for _, u := range updates {
		out = append(out, contract.PRFileViewedState{Path: u.Path, ViewedState: contract.FileViewedStateViewed})
	}
	return out, nil
}

func (g *stubPRGateway) AddReaction(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ string, c contract.ReactionContent) (contract.ReactionGroup, error) {
	return contract.ReactionGroup{Content: c, TotalCount: 1, ViewerHasReacted: true}, nil
}

func (g *stubPRGateway) RemoveReaction(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ string, c contract.ReactionContent) (contract.ReactionGroup, error) {
	return contract.ReactionGroup{Content: c}, nil
}

func (g *stubPRGateway) DeletePRBranch(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string) (contract.DeleteBranchResult, error) {
	return contract.DeleteBranchResult{Deleted: true, Branch: "feat"}, nil
}

func (g *stubPRGateway) RevertPullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number + 1}, nil
}

func (g *stubPRGateway) GetPullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number}, nil
}

func (g *stubPRGateway) ListPRCommits(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.PageInput) (contract.PRCommitPage, error) {
	return contract.PRCommitPage{}, nil
}

func (g *stubPRGateway) ListPRFiles(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.PageInput) (contract.PRFilePage, error) {
	return contract.PRFilePage{}, nil
}

func (g *stubPRGateway) GetPRDiff(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ int) (contract.PRDiff, error) {
	return contract.PRDiff{}, nil
}

func (g *stubPRGateway) ListPRChecks(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string) (contract.PRChecksSummary, error) {
	return contract.PRChecksSummary{}, nil
}

func (g *stubPRGateway) GetCheckJobLog(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int64, _ int) (contract.CheckJobLog, error) {
	return contract.CheckJobLog{}, nil
}

func (g *stubPRGateway) ListPRReviews(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.PageInput) (contract.PRReviewPage, error) {
	return contract.PRReviewPage{}, nil
}

func (g *stubPRGateway) ListPRThreads(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string, _ int) (contract.PRThreadPage, error) {
	return contract.PRThreadPage{}, nil
}

func (g *stubPRGateway) ListPRComments(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.PageInput) (contract.CommentPage, error) {
	return contract.CommentPage{}, nil
}

func (g *stubPRGateway) CreatePullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, input *contract.CreatePRInput) (contract.PullRequest, error) {
	return contract.PullRequest{Number: 9, Title: input.Title}, nil
}

func (g *stubPRGateway) UpdatePullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int, _ contract.UpdatePRPatch) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number}, nil
}

func (g *stubPRGateway) SetPullRequestDraft(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int, draft bool) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number, IsDraft: draft}, nil
}

func (g *stubPRGateway) ClosePullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number, Status: contract.PRStatusClosed}, nil
}

func (g *stubPRGateway) ReopenPullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number, Status: contract.PRStatusOpen}, nil
}

func (g *stubPRGateway) MergePullRequest(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, input contract.MergePRInput) (contract.MergePRResult, error) {
	g.lastMerge = input
	return contract.MergePRResult{Merged: true}, nil
}

func (g *stubPRGateway) SetPullRequestAutoMerge(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, number int, _ contract.AutoMergeInput) (contract.PullRequest, error) {
	return contract.PullRequest{Number: number}, nil
}

func (g *stubPRGateway) UpdatePullRequestBranch(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ string) error {
	return nil
}

func (g *stubPRGateway) SubmitPRReview(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _ contract.SubmitReviewInput) (contract.PRReview, error) {
	return contract.PRReview{ID: 1}, nil
}

func (g *stubPRGateway) CreatePRComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, body string) (contract.Comment, error) {
	return contract.Comment{ID: 1, Body: body}, nil
}

func (g *stubPRGateway) UpdatePRComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	return contract.Comment{ID: commentID, Body: body}, nil
}

func (g *stubPRGateway) DeletePRComment(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int64) error {
	return nil
}

func (g *stubPRGateway) ReplyPRReviewThread(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ int, _, body string) (contract.PRThreadComment, error) {
	return contract.PRThreadComment{Body: body}, nil
}

func (g *stubPRGateway) SetPRReviewThreadResolved(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, ref string, resolved bool) (contract.PRThread, error) {
	return contract.PRThread{NativeRef: ref, IsResolved: resolved}, nil
}

func (g *stubPRGateway) RerunPRChecks(_ context.Context, _ contract.RepoRef, _ contract.AccountSelector, _ contract.RerunChecksInput) error {
	return nil
}

func TestFindPullRequestByBranchAndValidations(t *testing.T) {
	t.Parallel()

	gw := &stubPRGateway{
		listResult: contract.PullRequestPage{
			PullRequests: []contract.PullRequest{{Number: 42, HeadBranch: "codex/gh"}},
		},
	}
	mgr := NewManager(gw)
	ref := contract.RepoRef{Owner: "org", Repo: "app"}
	acct := contract.AccountSelector{}

	res, err := mgr.FindPullRequestByBranch(t.Context(), ref, acct, contract.FindPRByBranchInput{HeadBranch: "codex/gh"})
	if err != nil || !res.Found || res.PullRequest == nil || res.PullRequest.Number != 42 {
		t.Fatalf("FindPullRequestByBranch: (%+v, %v)", res, err)
	}
	if gw.lastFilter.Status != "open" || gw.lastFilter.Sort != "updated" {
		t.Fatalf("unexpected filter: %+v", gw.lastFilter)
	}

	if _, err := mgr.CreatePullRequest(t.Context(), ref, acct, &contract.CreatePRInput{Title: "t"}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for missing branches, got %v", err)
	}
	if _, err := mgr.MergePullRequest(t.Context(), ref, acct, 42, contract.MergePRInput{Method: "fast-forward"}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for bad merge method, got %v", err)
	}
	if _, err := mgr.SubmitPRReview(t.Context(), ref, acct, 42, contract.SubmitReviewInput{Event: contract.ReviewEventRequestChanges}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty request_changes, got %v", err)
	}
	if err := mgr.RerunPRChecks(t.Context(), ref, acct, contract.RerunChecksInput{}); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for missing run/suite id, got %v", err)
	}
	if _, err := mgr.MergePullRequest(t.Context(), ref, acct, 42, contract.MergePRInput{Method: "SQUASH"}); err != nil || gw.lastMerge.Method != contract.MergeMethodSquash {
		t.Fatalf("expected normalized squash merge, got (%+v, %v)", gw.lastMerge, err)
	}
}
