// Package pullrequest validates and orchestrates GitHub pull request read and write operations.
package pullrequest

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
)

// Gateway wraps GitHub pull request APIs provided by the data layer.
type Gateway interface {
	ListPullRequests(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListPRFilter) (contract.PullRequestPage, error)
	GetPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error)
	ListPRCommits(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRCommitPage, error)
	ListPRFiles(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRFilePage, error)
	GetPRDiff(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, maxBytes int) (contract.PRDiff, error)
	ListPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, headSHA string) (contract.PRChecksSummary, error)
	GetCheckJobLog(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, jobID int64, maxBytes int) (contract.CheckJobLog, error)
	ListPRReviews(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRReviewPage, error)
	ListPRThreads(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, cursor string, limit int) (contract.PRThreadPage, error)
	ListPRComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error)

	CreatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreatePRInput) (contract.PullRequest, error)
	UpdatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdatePRPatch) (contract.PullRequest, error)
	SetPullRequestDraft(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, draft bool) (contract.PullRequest, error)
	ClosePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error)
	ReopenPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error)
	MergePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.MergePRInput) (contract.MergePRResult, error)
	SetPullRequestAutoMerge(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.AutoMergeInput) (contract.PullRequest, error)
	UpdatePullRequestBranch(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, expectedHeadSHA string) error
	SubmitPRReview(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.SubmitReviewInput) (contract.PRReview, error)
	CreatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error)
	UpdatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error)
	DeletePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error
	ReplyPRReviewThread(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, threadNativeRef, body string) (contract.PRThreadComment, error)
	SetPRReviewThreadResolved(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, threadNativeRef string, resolved bool) (contract.PRThread, error)
	RerunPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input contract.RerunChecksInput) error
}

// Manager implements contract.PullRequestService.
type Manager struct {
	gateway Gateway
}

var _ contract.PullRequestService = (*Manager)(nil)

// NewManager constructs a pull request Manager.
func NewManager(gateway Gateway) *Manager {
	return &Manager{gateway: gateway}
}

// ListPullRequests lists pull requests in a repository.
func (m *Manager) ListPullRequests(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, filter *contract.ListPRFilter) (contract.PullRequestPage, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.PullRequestPage{}, fmt.Errorf("validate repo ref: %w", err)
	}
	var normFilter contract.ListPRFilter
	if filter != nil {
		normFilter = *filter
	}
	if err := validatePRFilter(&normFilter); err != nil {
		return contract.PullRequestPage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPullRequests(ctx, norm, acct, &normFilter)
	if err != nil {
		return contract.PullRequestPage{}, fmt.Errorf("list pull requests: %w", err)
	}
	return out, nil
}

// FindPullRequestByBranch locates the latest pull request matching head_branch (defaulting to status "open").
func (m *Manager) FindPullRequestByBranch(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input contract.FindPRByBranchInput) (contract.FindPRByBranchResult, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.FindPRByBranchResult{}, fmt.Errorf("validate repo ref: %w", err)
	}
	head := strings.TrimSpace(input.HeadBranch)
	if head == "" {
		return contract.FindPRByBranchResult{}, fmt.Errorf("%w: head_branch is required", contract.ErrInvalidInput)
	}
	status := strings.ToLower(strings.TrimSpace(input.Status))
	if status == "" {
		status = "open"
	}
	if status != "open" && status != "closed" && status != "all" {
		return contract.FindPRByBranchResult{}, fmt.Errorf("%w: invalid status %q", contract.ErrInvalidInput, status)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	page, err := m.gateway.ListPullRequests(ctx, norm, acct, &contract.ListPRFilter{
		Status:     status,
		HeadBranch: head,
		BaseBranch: strings.TrimSpace(input.BaseBranch),
		Sort:       "updated",
		Direction:  "desc",
		Page:       contract.PageInput{Page: 1, PerPage: 10},
	})
	if err != nil {
		return contract.FindPRByBranchResult{}, fmt.Errorf("find pull request by branch: %w", err)
	}
	if len(page.PullRequests) == 0 {
		return contract.FindPRByBranchResult{Found: false}, nil
	}
	pr := page.PullRequests[0]
	return contract.FindPRByBranchResult{Found: true, PullRequest: &pr}, nil
}

// GetPullRequest fetches aggregated detail for a single pull request.
func (m *Manager) GetPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetPullRequest(ctx, norm, acct, number)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("get pull request: %w", err)
	}
	return out, nil
}

// ListPRCommits lists commits on a pull request.
func (m *Manager) ListPRCommits(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRCommitPage, error) {
	norm, err := validateRepoNumberPage(ref, number, page)
	if err != nil {
		return contract.PRCommitPage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRCommits(ctx, norm, acct, number, page)
	if err != nil {
		return contract.PRCommitPage{}, fmt.Errorf("list pr commits: %w", err)
	}
	return out, nil
}

// ListPRFiles lists files modified by a pull request.
func (m *Manager) ListPRFiles(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRFilePage, error) {
	norm, err := validateRepoNumberPage(ref, number, page)
	if err != nil {
		return contract.PRFilePage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRFiles(ctx, norm, acct, number, page)
	if err != nil {
		return contract.PRFilePage{}, fmt.Errorf("list pr files: %w", err)
	}
	return out, nil
}

// GetPRDiff fetches the raw unified diff of a pull request.
func (m *Manager) GetPRDiff(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, maxBytes int) (contract.PRDiff, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PRDiff{}, err
	}
	if maxBytes < 0 {
		return contract.PRDiff{}, fmt.Errorf("%w: max_bytes must be >= 0", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetPRDiff(ctx, norm, acct, number, maxBytes)
	if err != nil {
		return contract.PRDiff{}, fmt.Errorf("get pr diff: %w", err)
	}
	return out, nil
}

// ListPRChecks lists check runs and commit statuses for a pull request.
func (m *Manager) ListPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, headSHA string) (contract.PRChecksSummary, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.PRChecksSummary{}, fmt.Errorf("validate repo ref: %w", err)
	}
	headSHA = strings.TrimSpace(headSHA)
	if number <= 0 && headSHA == "" {
		return contract.PRChecksSummary{}, fmt.Errorf("%w: number or head_sha is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRChecks(ctx, norm, acct, number, headSHA)
	if err != nil {
		return contract.PRChecksSummary{}, fmt.Errorf("list pr checks: %w", err)
	}
	return out, nil
}

// GetCheckJobLog downloads the Actions job log tail for jobID.
func (m *Manager) GetCheckJobLog(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, jobID int64, maxBytes int) (contract.CheckJobLog, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.CheckJobLog{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if jobID <= 0 {
		return contract.CheckJobLog{}, fmt.Errorf("%w: job_id must be positive", contract.ErrInvalidInput)
	}
	if maxBytes < 0 {
		return contract.CheckJobLog{}, fmt.Errorf("%w: max_bytes must be >= 0", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.GetCheckJobLog(ctx, norm, acct, jobID, maxBytes)
	if err != nil {
		return contract.CheckJobLog{}, fmt.Errorf("get check job log: %w", err)
	}
	return out, nil
}

// ListPRReviews lists reviews submitted on a pull request.
func (m *Manager) ListPRReviews(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.PRReviewPage, error) {
	norm, err := validateRepoNumberPage(ref, number, page)
	if err != nil {
		return contract.PRReviewPage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRReviews(ctx, norm, acct, number, page)
	if err != nil {
		return contract.PRReviewPage{}, fmt.Errorf("list pr reviews: %w", err)
	}
	return out, nil
}

// ListPRThreads lists inline code review threads on a pull request.
func (m *Manager) ListPRThreads(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, cursor string, limit int) (contract.PRThreadPage, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PRThreadPage{}, err
	}
	if limit < 0 || limit > 100 {
		return contract.PRThreadPage{}, fmt.Errorf("%w: limit must be in [0, 100]", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRThreads(ctx, norm, acct, number, strings.TrimSpace(cursor), limit)
	if err != nil {
		return contract.PRThreadPage{}, fmt.Errorf("list pr threads: %w", err)
	}
	return out, nil
}

// ListPRComments lists timeline comments on a pull request.
func (m *Manager) ListPRComments(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, page contract.PageInput) (contract.CommentPage, error) {
	norm, err := validateRepoNumberPage(ref, number, page)
	if err != nil {
		return contract.CommentPage{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ListPRComments(ctx, norm, acct, number, page)
	if err != nil {
		return contract.CommentPage{}, fmt.Errorf("list pr comments: %w", err)
	}
	return out, nil
}

// CreatePullRequest creates a new pull request.
func (m *Manager) CreatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input *contract.CreatePRInput) (contract.PullRequest, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if input == nil {
		return contract.PullRequest{}, fmt.Errorf("%w: input is required", contract.ErrInvalidInput)
	}
	normInput := *input
	normInput.Title = strings.TrimSpace(normInput.Title)
	normInput.HeadBranch = strings.TrimSpace(normInput.HeadBranch)
	normInput.BaseBranch = strings.TrimSpace(normInput.BaseBranch)
	if normInput.Title == "" || normInput.HeadBranch == "" || normInput.BaseBranch == "" {
		return contract.PullRequest{}, fmt.Errorf("%w: title, head_branch, and base_branch are required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.CreatePullRequest(ctx, norm, acct, &normInput)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("create pull request: %w", err)
	}
	return out, nil
}

// UpdatePullRequest updates mutable fields on a pull request.
func (m *Manager) UpdatePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, patch contract.UpdatePRPatch) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	if patch.Title != nil && strings.TrimSpace(*patch.Title) == "" {
		return contract.PullRequest{}, fmt.Errorf("%w: title cannot be empty", contract.ErrInvalidInput)
	}
	if patch.BaseBranch != nil && strings.TrimSpace(*patch.BaseBranch) == "" {
		return contract.PullRequest{}, fmt.Errorf("%w: base_branch cannot be empty", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.UpdatePullRequest(ctx, norm, acct, number, patch)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("update pull request: %w", err)
	}
	return out, nil
}

// SetPullRequestDraft toggles a pull request between draft and ready-for-review.
func (m *Manager) SetPullRequestDraft(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, draft bool) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SetPullRequestDraft(ctx, norm, acct, number, draft)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("set pull request draft: %w", err)
	}
	return out, nil
}

// ClosePullRequest closes an open pull request.
func (m *Manager) ClosePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ClosePullRequest(ctx, norm, acct, number)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("close pull request: %w", err)
	}
	return out, nil
}

// ReopenPullRequest reopens a closed pull request.
func (m *Manager) ReopenPullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ReopenPullRequest(ctx, norm, acct, number)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("reopen pull request: %w", err)
	}
	return out, nil
}

// MergePullRequest merges a pull request using the requested merge method.
func (m *Manager) MergePullRequest(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.MergePRInput) (contract.MergePRResult, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.MergePRResult{}, err
	}
	method, err := normalizeMergeMethod(input.Method)
	if err != nil {
		return contract.MergePRResult{}, err
	}
	input.Method = method
	input.ExpectedHeadSHA = strings.TrimSpace(input.ExpectedHeadSHA)
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.MergePullRequest(ctx, norm, acct, number, input)
	if err != nil {
		return contract.MergePRResult{}, fmt.Errorf("merge pull request: %w", err)
	}
	return out, nil
}

// SetPullRequestAutoMerge enables or disables auto-merge on a pull request.
func (m *Manager) SetPullRequestAutoMerge(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.AutoMergeInput) (contract.PullRequest, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PullRequest{}, err
	}
	if input.Enabled {
		method, methodErr := normalizeMergeMethod(input.Method)
		if methodErr != nil {
			return contract.PullRequest{}, methodErr
		}
		input.Method = method
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SetPullRequestAutoMerge(ctx, norm, acct, number, input)
	if err != nil {
		return contract.PullRequest{}, fmt.Errorf("set pull request auto merge: %w", err)
	}
	return out, nil
}

// UpdatePullRequestBranch updates a pull request branch from its base branch.
func (m *Manager) UpdatePullRequestBranch(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, expectedHeadSHA string) error {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return err
	}
	acct.Login = strings.TrimSpace(acct.Login)
	if err := m.gateway.UpdatePullRequestBranch(ctx, norm, acct, number, strings.TrimSpace(expectedHeadSHA)); err != nil {
		return fmt.Errorf("update pull request branch: %w", err)
	}
	return nil
}

// SubmitPRReview submits a review on a pull request.
func (m *Manager) SubmitPRReview(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, input contract.SubmitReviewInput) (contract.PRReview, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PRReview{}, err
	}
	ev := contract.ReviewEvent(strings.ToLower(strings.TrimSpace(string(input.Event))))
	switch ev {
	case contract.ReviewEventApprove, contract.ReviewEventRequestChanges, contract.ReviewEventComment:
		input.Event = ev
	default:
		return contract.PRReview{}, fmt.Errorf("%w: invalid review event %q", contract.ErrInvalidInput, ev)
	}
	if ev == contract.ReviewEventRequestChanges && strings.TrimSpace(input.Body) == "" && len(input.Comments) == 0 {
		return contract.PRReview{}, fmt.Errorf("%w: request_changes requires body or inline comments", contract.ErrInvalidInput)
	}
	for _, c := range input.Comments {
		if strings.TrimSpace(c.Path) == "" || c.Line <= 0 || strings.TrimSpace(c.Body) == "" {
			return contract.PRReview{}, fmt.Errorf("%w: inline review comment requires path, positive line, and body", contract.ErrInvalidInput)
		}
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SubmitPRReview(ctx, norm, acct, number, input)
	if err != nil {
		return contract.PRReview{}, fmt.Errorf("submit pr review: %w", err)
	}
	return out, nil
}

// CreatePRComment creates a timeline comment on a pull request.
func (m *Manager) CreatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, body string) (contract.Comment, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.Comment{}, err
	}
	if strings.TrimSpace(body) == "" {
		return contract.Comment{}, fmt.Errorf("%w: comment body is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.CreatePRComment(ctx, norm, acct, number, body)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("create pr comment: %w", err)
	}
	return out, nil
}

// UpdatePRComment updates an existing pull request timeline comment.
func (m *Manager) UpdatePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64, body string) (contract.Comment, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if commentID <= 0 {
		return contract.Comment{}, fmt.Errorf("%w: comment_id must be positive", contract.ErrInvalidInput)
	}
	if strings.TrimSpace(body) == "" {
		return contract.Comment{}, fmt.Errorf("%w: comment body is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.UpdatePRComment(ctx, norm, acct, commentID, body)
	if err != nil {
		return contract.Comment{}, fmt.Errorf("update pr comment: %w", err)
	}
	return out, nil
}

// DeletePRComment deletes a pull request timeline comment.
func (m *Manager) DeletePRComment(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, commentID int64) error {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return fmt.Errorf("validate repo ref: %w", err)
	}
	if commentID <= 0 {
		return fmt.Errorf("%w: comment_id must be positive", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	if err := m.gateway.DeletePRComment(ctx, norm, acct, commentID); err != nil {
		return fmt.Errorf("delete pr comment: %w", err)
	}
	return nil
}

// ReplyPRReviewThread replies to an inline pull request review thread.
func (m *Manager) ReplyPRReviewThread(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, number int, threadNativeRef, body string) (contract.PRThreadComment, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.PRThreadComment{}, err
	}
	threadNativeRef = strings.TrimSpace(threadNativeRef)
	if threadNativeRef == "" {
		return contract.PRThreadComment{}, fmt.Errorf("%w: thread_native_ref is required", contract.ErrInvalidInput)
	}
	if strings.TrimSpace(body) == "" {
		return contract.PRThreadComment{}, fmt.Errorf("%w: reply body is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.ReplyPRReviewThread(ctx, norm, acct, number, threadNativeRef, body)
	if err != nil {
		return contract.PRThreadComment{}, fmt.Errorf("reply pr review thread: %w", err)
	}
	return out, nil
}

// SetPRReviewThreadResolved resolves or unresolves an inline pull request review thread.
func (m *Manager) SetPRReviewThreadResolved(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, threadNativeRef string, resolved bool) (contract.PRThread, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.PRThread{}, fmt.Errorf("validate repo ref: %w", err)
	}
	threadNativeRef = strings.TrimSpace(threadNativeRef)
	if threadNativeRef == "" {
		return contract.PRThread{}, fmt.Errorf("%w: thread_native_ref is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	out, err := m.gateway.SetPRReviewThreadResolved(ctx, norm, acct, threadNativeRef, resolved)
	if err != nil {
		return contract.PRThread{}, fmt.Errorf("set pr review thread resolved: %w", err)
	}
	return out, nil
}

// RerunPRChecks triggers a rerun of a workflow run or check suite.
func (m *Manager) RerunPRChecks(ctx context.Context, ref contract.RepoRef, acct contract.AccountSelector, input contract.RerunChecksInput) error {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return fmt.Errorf("validate repo ref: %w", err)
	}
	if input.WorkflowRunID <= 0 && input.CheckSuiteID <= 0 {
		return fmt.Errorf("%w: workflow_run_id or check_suite_id is required", contract.ErrInvalidInput)
	}
	acct.Login = strings.TrimSpace(acct.Login)
	if err := m.gateway.RerunPRChecks(ctx, norm, acct, input); err != nil {
		return fmt.Errorf("rerun pr checks: %w", err)
	}
	return nil
}

func validateRepoAndNumber(ref contract.RepoRef, number int) (contract.RepoRef, error) {
	norm, err := bizrepo.ValidateRepoRef(ref)
	if err != nil {
		return contract.RepoRef{}, fmt.Errorf("validate repo ref: %w", err)
	}
	if number <= 0 {
		return contract.RepoRef{}, fmt.Errorf("%w: pull request number must be positive", contract.ErrInvalidInput)
	}
	return norm, nil
}

func validateRepoNumberPage(ref contract.RepoRef, number int, page contract.PageInput) (contract.RepoRef, error) {
	norm, err := validateRepoAndNumber(ref, number)
	if err != nil {
		return contract.RepoRef{}, err
	}
	if err := bizrepo.ValidatePageInput(page); err != nil {
		return contract.RepoRef{}, fmt.Errorf("validate page input: %w", err)
	}
	return norm, nil
}

func validatePRFilter(f *contract.ListPRFilter) error {
	if err := bizrepo.ValidatePageInput(f.Page); err != nil {
		return fmt.Errorf("validate page input: %w", err)
	}
	f.Status = strings.ToLower(strings.TrimSpace(f.Status))
	switch f.Status {
	case "", "open", "closed", "all":
	default:
		return fmt.Errorf("%w: invalid pull request status filter %q", contract.ErrInvalidInput, f.Status)
	}
	f.Sort = strings.ToLower(strings.TrimSpace(f.Sort))
	switch f.Sort {
	case "", "created", "updated", "popularity", "long-running":
	default:
		return fmt.Errorf("%w: invalid pull request sort %q", contract.ErrInvalidInput, f.Sort)
	}
	f.Direction = strings.ToLower(strings.TrimSpace(f.Direction))
	switch f.Direction {
	case "", "asc", "desc":
	default:
		return fmt.Errorf("%w: invalid direction %q", contract.ErrInvalidInput, f.Direction)
	}
	return nil
}

func normalizeMergeMethod(raw contract.MergeMethod) (contract.MergeMethod, error) {
	method := contract.MergeMethod(strings.ToLower(strings.TrimSpace(string(raw))))
	switch method {
	case "", contract.MergeMethodMerge, contract.MergeMethodSquash, contract.MergeMethodRebase:
		return method, nil
	default:
		return "", fmt.Errorf("%w: invalid merge method %q", contract.ErrInvalidInput, method)
	}
}
