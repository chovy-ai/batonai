// Package runtime adapts infra/github, infra/worktree, and infra/stream for modules/github.
package runtime

import (
	"context"
	"errors"
	"fmt"

	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizauth "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/auth"
	bizghissue "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/ghissue"
	bizpr "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/pullrequest"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
)

type resourceKind uint8

const (
	resourceRepo resourceKind = iota
	resourcePR
	resourcePRThread
	resourceIssue
)

// GitHubAdapter bridges infra/github.Service to modules/github biz gateways and maps upstream APIError
// values into module-level 211xxx business errors.
type GitHubAdapter struct {
	svc infragh.Service
}

var (
	_ bizauth.Gateway    = (*GitHubAdapter)(nil)
	_ bizrepo.Gateway    = (*GitHubAdapter)(nil)
	_ bizpr.Gateway      = (*GitHubAdapter)(nil)
	_ bizghissue.Gateway = (*GitHubAdapter)(nil)
)

// NewGitHubAdapter wraps an infra/github.Service.
func NewGitHubAdapter(svc infragh.Service) *GitHubAdapter {
	return &GitHubAdapter{svc: svc}
}

// GetAuthStatus delegates to infra/github.
func (a *GitHubAdapter) GetAuthStatus(ctx context.Context) (contract.AuthStatus, error) {
	out, err := a.svc.GetAuthStatus(ctx)
	return out, mapError(err, resourceRepo)
}

// StartLogin delegates to infra/github.
func (a *GitHubAdapter) StartLogin(ctx context.Context, input contract.StartLoginInput, onUpdate func(contract.LoginSession)) (contract.LoginSession, error) {
	out, err := a.svc.StartLogin(ctx, input, onUpdate)
	return out, mapError(err, resourceRepo)
}

// GetLoginSession delegates to infra/github.
func (a *GitHubAdapter) GetLoginSession(ctx context.Context, loginID string) (contract.LoginSession, error) {
	out, err := a.svc.GetLoginSession(ctx, loginID)
	return out, mapError(err, resourceRepo)
}

// CancelLogin delegates to infra/github.
func (a *GitHubAdapter) CancelLogin(ctx context.Context, loginID string) error {
	return mapError(a.svc.CancelLogin(ctx, loginID), resourceRepo)
}

// LoginWithToken delegates to infra/github.
func (a *GitHubAdapter) LoginWithToken(ctx context.Context, host, token string) (contract.AuthStatus, error) {
	out, err := a.svc.LoginWithToken(ctx, host, token)
	return out, mapError(err, resourceRepo)
}

// SwitchAccount delegates to infra/github.
func (a *GitHubAdapter) SwitchAccount(ctx context.Context, host, login string) (contract.AuthStatus, error) {
	out, err := a.svc.SwitchAccount(ctx, host, login)
	return out, mapError(err, resourceRepo)
}

// Logout delegates to infra/github.
func (a *GitHubAdapter) Logout(ctx context.Context, host, login string) (contract.AuthStatus, error) {
	out, err := a.svc.Logout(ctx, host, login)
	return out, mapError(err, resourceRepo)
}

// RefreshScopes delegates to infra/github.
func (a *GitHubAdapter) RefreshScopes(ctx context.Context, host string, scopes []string, onUpdate func(contract.LoginSession)) (contract.LoginSession, error) {
	out, err := a.svc.RefreshScopes(ctx, host, scopes, onUpdate)
	return out, mapError(err, resourceRepo)
}

// GetRepo delegates to infra/github.
func (a *GitHubAdapter) GetRepo(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector) (contract.Repo, error) {
	out, err := a.svc.GetRepo(ctx, ref, acct)
	return out, mapError(err, resourceRepo)
}

// ListRepoLabels delegates to infra/github.
func (a *GitHubAdapter) ListRepoLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, page contract.PageInput) (contract.LabelPage, error) {
	out, err := a.svc.ListRepoLabels(ctx, ref, acct, page)
	return out, mapError(err, resourceRepo)
}

// ListRepoMilestones delegates to infra/github.
func (a *GitHubAdapter) ListRepoMilestones(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, status string, page contract.PageInput) (contract.MilestonePage, error) {
	out, err := a.svc.ListRepoMilestones(ctx, ref, acct, status, page)
	return out, mapError(err, resourceRepo)
}

// ListPullRequests delegates to infra/github.
func (a *GitHubAdapter) ListPullRequests(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListPRFilter) (contract.PullRequestPage, error) {
	out, err := a.svc.ListPullRequests(ctx, ref, acct, filter)
	return out, mapError(err, resourceRepo)
}

// GetPullRequest delegates to infra/github.
func (a *GitHubAdapter) GetPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	out, err := a.svc.GetPullRequest(ctx, ref, acct, number)
	return out, mapError(err, resourcePR)
}

// ListPRCommits delegates to infra/github.
func (a *GitHubAdapter) ListPRCommits(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRCommitPage, error) {
	out, err := a.svc.ListPRCommits(ctx, ref, acct, number, page)
	return out, mapError(err, resourcePR)
}

// ListPRFiles delegates to infra/github.
func (a *GitHubAdapter) ListPRFiles(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRFilePage, error) {
	out, err := a.svc.ListPRFiles(ctx, ref, acct, number, page)
	return out, mapError(err, resourcePR)
}

// GetPRDiff delegates to infra/github.
func (a *GitHubAdapter) GetPRDiff(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, maxBytes int) (contract.PRDiff, error) {
	out, err := a.svc.GetPRDiff(ctx, ref, acct, number, maxBytes)
	return out, mapError(err, resourcePR)
}

// ListPRChecks delegates to infra/github.
func (a *GitHubAdapter) ListPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, headSHA string) (contract.PRChecksSummary, error) {
	out, err := a.svc.ListPRChecks(ctx, ref, acct, number, headSHA)
	return out, mapError(err, resourcePR)
}

// GetCheckJobLog delegates to infra/github.
func (a *GitHubAdapter) GetCheckJobLog(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, jobID int64, maxBytes int) (contract.CheckJobLog, error) {
	out, err := a.svc.GetCheckJobLog(ctx, ref, acct, jobID, maxBytes)
	return out, mapError(err, resourcePR)
}

// ListPRReviews delegates to infra/github.
func (a *GitHubAdapter) ListPRReviews(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRReviewPage, error) {
	out, err := a.svc.ListPRReviews(ctx, ref, acct, number, page)
	return out, mapError(err, resourcePR)
}

// ListPRThreads delegates to infra/github.
func (a *GitHubAdapter) ListPRThreads(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, cursor string, limit int) (contract.PRThreadPage, error) {
	out, err := a.svc.ListPRThreads(ctx, ref, acct, number, cursor, limit)
	return out, mapError(err, resourcePR)
}

// ListPRComments delegates to infra/github.
func (a *GitHubAdapter) ListPRComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error) {
	out, err := a.svc.ListPRComments(ctx, ref, acct, number, page)
	return out, mapError(err, resourcePR)
}

// CreatePullRequest delegates to infra/github.
func (a *GitHubAdapter) CreatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreatePRInput) (contract.PullRequest, error) {
	out, err := a.svc.CreatePullRequest(ctx, ref, acct, input)
	return out, mapError(err, resourceRepo)
}

// UpdatePullRequest delegates to infra/github.
func (a *GitHubAdapter) UpdatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdatePRPatch) (contract.PullRequest, error) {
	out, err := a.svc.UpdatePullRequest(ctx, ref, acct, number, patch)
	return out, mapError(err, resourcePR)
}

// SetPullRequestDraft delegates to infra/github.
func (a *GitHubAdapter) SetPullRequestDraft(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, draft bool) (contract.PullRequest, error) {
	out, err := a.svc.SetPullRequestDraft(ctx, ref, acct, number, draft)
	return out, mapError(err, resourcePR)
}

// ClosePullRequest delegates to infra/github.
func (a *GitHubAdapter) ClosePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	out, err := a.svc.ClosePullRequest(ctx, ref, acct, number)
	return out, mapError(err, resourcePR)
}

// ReopenPullRequest delegates to infra/github.
func (a *GitHubAdapter) ReopenPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	out, err := a.svc.ReopenPullRequest(ctx, ref, acct, number)
	return out, mapError(err, resourcePR)
}

// MergePullRequest delegates to infra/github.
func (a *GitHubAdapter) MergePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.MergePRInput) (contract.MergePRResult, error) {
	out, err := a.svc.MergePullRequest(ctx, ref, acct, number, input)
	return out, mapError(err, resourcePR)
}

// SetPullRequestAutoMerge delegates to infra/github.
func (a *GitHubAdapter) SetPullRequestAutoMerge(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.AutoMergeInput) (contract.PullRequest, error) {
	out, err := a.svc.SetPullRequestAutoMerge(ctx, ref, acct, number, input)
	return out, mapError(err, resourcePR)
}

// UpdatePullRequestBranch delegates to infra/github.
func (a *GitHubAdapter) UpdatePullRequestBranch(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, expectedHeadSHA string) error {
	return mapError(a.svc.UpdatePullRequestBranch(ctx, ref, acct, number, expectedHeadSHA), resourcePR)
}

// SubmitPRReview delegates to infra/github.
func (a *GitHubAdapter) SubmitPRReview(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.SubmitReviewInput) (contract.PRReview, error) {
	out, err := a.svc.SubmitPRReview(ctx, ref, acct, number, input)
	return out, mapError(err, resourcePR)
}

// CreatePRComment delegates to infra/github.
func (a *GitHubAdapter) CreatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error) {
	out, err := a.svc.CreatePRComment(ctx, ref, acct, number, body)
	return out, mapError(err, resourcePR)
}

// UpdatePRComment delegates to infra/github.
func (a *GitHubAdapter) UpdatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	out, err := a.svc.UpdatePRComment(ctx, ref, acct, commentID, body)
	return out, mapError(err, resourcePR)
}

// DeletePRComment delegates to infra/github.
func (a *GitHubAdapter) DeletePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error {
	return mapError(a.svc.DeletePRComment(ctx, ref, acct, commentID), resourcePR)
}

// ReplyPRReviewThread delegates to infra/github.
func (a *GitHubAdapter) ReplyPRReviewThread(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, threadNativeRef, body string) (contract.PRThreadComment, error) {
	out, err := a.svc.ReplyPRReviewThread(ctx, ref, acct, number, threadNativeRef, body)
	return out, mapError(err, resourcePRThread)
}

// SetPRReviewThreadResolved delegates to infra/github.
func (a *GitHubAdapter) SetPRReviewThreadResolved(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, threadNativeRef string, resolved bool) (contract.PRThread, error) {
	out, err := a.svc.SetPRReviewThreadResolved(ctx, ref, acct, threadNativeRef, resolved)
	return out, mapError(err, resourcePRThread)
}

// RerunPRChecks delegates to infra/github.
func (a *GitHubAdapter) RerunPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input contract.RerunChecksInput) error {
	return mapError(a.svc.RerunPRChecks(ctx, ref, acct, input), resourcePR)
}

// ListIssues delegates to infra/github.
func (a *GitHubAdapter) ListIssues(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListIssueFilter) (contract.GitHubIssuePage, error) {
	out, err := a.svc.ListIssues(ctx, ref, acct, filter)
	return out, mapError(err, resourceRepo)
}

// GetIssue delegates to infra/github.
func (a *GitHubAdapter) GetIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.GitHubIssue, error) {
	out, err := a.svc.GetIssue(ctx, ref, acct, number)
	return out, mapError(err, resourceIssue)
}

// ListIssueComments delegates to infra/github.
func (a *GitHubAdapter) ListIssueComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error) {
	out, err := a.svc.ListIssueComments(ctx, ref, acct, number, page)
	return out, mapError(err, resourceIssue)
}

// CreateIssue delegates to infra/github.
func (a *GitHubAdapter) CreateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreateIssueInput) (contract.GitHubIssue, error) {
	out, err := a.svc.CreateIssue(ctx, ref, acct, input)
	return out, mapError(err, resourceRepo)
}

// UpdateIssue delegates to infra/github.
func (a *GitHubAdapter) UpdateIssue(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdateIssuePatch) (contract.GitHubIssue, error) {
	out, err := a.svc.UpdateIssue(ctx, ref, acct, number, patch)
	return out, mapError(err, resourceIssue)
}

// SetIssueLabels delegates to infra/github.
func (a *GitHubAdapter) SetIssueLabels(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, labels []string) ([]contract.Label, error) {
	out, err := a.svc.SetIssueLabels(ctx, ref, acct, number, labels)
	return out, mapError(err, resourceIssue)
}

// SetIssueAssignees delegates to infra/github.
func (a *GitHubAdapter) SetIssueAssignees(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, assignees []string) ([]contract.User, error) {
	out, err := a.svc.SetIssueAssignees(ctx, ref, acct, number, assignees)
	return out, mapError(err, resourceIssue)
}

// CreateIssueComment delegates to infra/github.
func (a *GitHubAdapter) CreateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error) {
	out, err := a.svc.CreateIssueComment(ctx, ref, acct, number, body)
	return out, mapError(err, resourceIssue)
}

// UpdateIssueComment delegates to infra/github.
func (a *GitHubAdapter) UpdateIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	out, err := a.svc.UpdateIssueComment(ctx, ref, acct, commentID, body)
	return out, mapError(err, resourceIssue)
}

// DeleteIssueComment delegates to infra/github.
func (a *GitHubAdapter) DeleteIssueComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error {
	return mapError(a.svc.DeleteIssueComment(ctx, ref, acct, commentID), resourceIssue)
}

func mapError(err error, kind resourceKind) error {
	if err == nil {
		return nil
	}
	var apiErr *infragh.APIError
	if !errors.As(err, &apiErr) {
		return fmt.Errorf("infra github: %w", err)
	}
	switch apiErr.Kind {
	case "not_found":
		return wrapAPIError(notFoundErrorFor(kind), apiErr.Message)
	case "permission_denied":
		return wrapAPIError(contract.ErrPermissionDenied, apiErr.Message)
	case "head_mismatch":
		return wrapAPIError(contract.ErrPRHeadMismatch, apiErr.Message)
	case "conflict":
		return wrapAPIError(contract.ErrPRMergeConflict, apiErr.Message)
	case "validation":
		return wrapAPIError(contract.ErrInvalidInput, apiErr.Message)
	default:
		return wrapAPIError(infragh.ErrUpstreamError, apiErr.Message)
	}
}

func notFoundErrorFor(kind resourceKind) error {
	switch kind {
	case resourceRepo:
		return contract.ErrRepoNotFound
	case resourcePR:
		return contract.ErrPRNotFound
	case resourcePRThread:
		return contract.ErrPRThreadNotFound
	case resourceIssue:
		return contract.ErrIssueNotFound
	default:
		return contract.ErrRepoNotFound
	}
}

func wrapAPIError(sentinel error, detail string) error {
	if detail == "" {
		return sentinel
	}
	return fmt.Errorf("%w: %s", sentinel, detail)
}
