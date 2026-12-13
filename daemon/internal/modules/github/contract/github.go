// Package contract defines the public types, business error codes, stream topics, and service interfaces for modules/github.
package contract

import (
	"context"

	infragh "github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/shared/errs"
)

// DefaultHost is the public GitHub hostname used when RepoRef.Host is omitted.
const DefaultHost = infragh.DefaultHost

// Stream topic and push event types for GitHub authentication updates.
const (
	TopicGitHubAuth  = "github_auth"
	PushLoginUpdated = "github_auth.login_updated"
	PushAuthUpdated  = "github_auth.updated"
)

var (
	// ErrInvalidRepoRef rejects a malformed or incomplete GitHub repository reference.
	ErrInvalidRepoRef = errs.New(211001, "github_invalid_repo_ref", "invalid GitHub repository reference")
	// ErrInvalidInput rejects invalid request parameters for a GitHub operation.
	ErrInvalidInput = errs.New(211002, "github_invalid_input", "invalid GitHub request input")
	// ErrRepoNotFound reports that the target GitHub repository does not exist or is inaccessible.
	ErrRepoNotFound = errs.New(211003, "github_repo_not_found", "GitHub repository not found")
	// ErrPRNotFound reports that the target GitHub pull request does not exist.
	ErrPRNotFound = errs.New(211004, "github_pr_not_found", "GitHub pull request not found")
	// ErrPRMergeConflict reports that a pull request cannot be merged due to conflicts or branch protection.
	ErrPRMergeConflict = errs.New(211005, "github_pr_merge_conflict", "GitHub pull request cannot be merged due to conflicts or policy")
	// ErrPRHeadMismatch reports that the pull request head commit SHA does not match the caller's expectation.
	ErrPRHeadMismatch = errs.New(211006, "github_pr_head_mismatch", "GitHub pull request head commit SHA does not match expected head")
	// ErrPRThreadNotFound reports that a pull request review thread could not be found.
	ErrPRThreadNotFound = errs.New(211007, "github_pr_thread_not_found", "GitHub pull request review thread not found")
	// ErrIssueNotFound reports that the target GitHub issue does not exist.
	ErrIssueNotFound = errs.New(211008, "github_issue_not_found", "GitHub issue not found")
	// ErrPermissionDenied reports that the authenticated GitHub account lacks permission for the operation.
	ErrPermissionDenied = errs.New(211009, "github_permission_denied", "GitHub permission denied for requested operation")
	// ErrFileNotFound reports that the target repository file was not found at the requested ref.
	ErrFileNotFound = errs.New(211010, "github_file_not_found", "GitHub repository file not found")
	// ErrCommentNotFound reports that a pull request review comment could not be found.
	ErrCommentNotFound = errs.New(211011, "github_comment_not_found", "GitHub comment not found")
	// ErrBranchNotDeletable reports that a pull request head branch cannot be deleted safely.
	ErrBranchNotDeletable = errs.New(211012, "github_branch_not_deletable", "GitHub branch cannot be deleted")
	// ErrBranchHeadMoved reports that a branch tip moved past the caller's expected commit SHA.
	ErrBranchHeadMoved = errs.New(211013, "github_branch_head_moved", "GitHub branch head commit SHA has moved")
	// ErrFeatureUnsupported reports that the target GitHub host does not support the requested operation.
	ErrFeatureUnsupported = errs.New(211014, "github_feature_unsupported", "GitHub host does not support this operation")
)

// Type aliases re-exporting infra/github domain types so callers depend only on modules/github/contract.
type (
	// LoginStatus aliases infragh.LoginStatus.
	LoginStatus = infragh.LoginStatus
	// PRStatus aliases infragh.PRStatus.
	PRStatus = infragh.PRStatus
	// Mergeability aliases infragh.Mergeability.
	Mergeability = infragh.Mergeability
	// MergeMethod aliases infragh.MergeMethod.
	MergeMethod = infragh.MergeMethod
	// ChecksStatus aliases infragh.ChecksStatus.
	ChecksStatus = infragh.ChecksStatus
	// CheckKind aliases infragh.CheckKind.
	CheckKind = infragh.CheckKind
	// ReviewStatus aliases infragh.ReviewStatus.
	ReviewStatus = infragh.ReviewStatus
	// ReviewDecision aliases infragh.ReviewDecision.
	ReviewDecision = infragh.ReviewDecision
	// ReviewEvent aliases infragh.ReviewEvent.
	ReviewEvent = infragh.ReviewEvent
	// IssueStatus aliases infragh.IssueStatus.
	IssueStatus = infragh.IssueStatus
	// IssueStatusReason aliases infragh.IssueStatusReason.
	IssueStatusReason = infragh.IssueStatusReason
	// ReactionContent aliases infragh.ReactionContent.
	ReactionContent = infragh.ReactionContent
	// FileViewedState aliases infragh.FileViewedState.
	FileViewedState = infragh.FileViewedState

	// RepoRef aliases infragh.RepoRef.
	RepoRef = infragh.RepoRef
	// AccountSelector aliases infragh.AccountSelector.
	AccountSelector = infragh.AccountSelector
	// AuthAccount aliases infragh.AuthAccount.
	AuthAccount = infragh.AuthAccount
	// AuthStatus aliases infragh.AuthStatus.
	AuthStatus = infragh.AuthStatus
	// StartLoginInput aliases infragh.StartLoginInput.
	StartLoginInput = infragh.StartLoginInput
	// LoginSession aliases infragh.LoginSession.
	LoginSession = infragh.LoginSession
	// User aliases infragh.User.
	User = infragh.User
	// Label aliases infragh.Label.
	Label = infragh.Label
	// Milestone aliases infragh.Milestone.
	Milestone = infragh.Milestone
	// RepoPermissions aliases infragh.RepoPermissions.
	RepoPermissions = infragh.RepoPermissions
	// Repo aliases infragh.Repo.
	Repo = infragh.Repo
	// PageInput aliases infragh.PageInput.
	PageInput = infragh.PageInput
	// PageInfo aliases infragh.PageInfo.
	PageInfo = infragh.PageInfo
	// LabelPage aliases infragh.LabelPage.
	LabelPage = infragh.LabelPage
	// MilestonePage aliases infragh.MilestonePage.
	MilestonePage = infragh.MilestonePage
	// PullRequest aliases infragh.PullRequest.
	PullRequest = infragh.PullRequest
	// ListPRFilter aliases infragh.ListPRFilter.
	ListPRFilter = infragh.ListPRFilter
	// PullRequestPage aliases infragh.PullRequestPage.
	PullRequestPage = infragh.PullRequestPage
	// PRCommit aliases infragh.PRCommit.
	PRCommit = infragh.PRCommit
	// PRCommitPage aliases infragh.PRCommitPage.
	PRCommitPage = infragh.PRCommitPage
	// PRFile aliases infragh.PRFile.
	PRFile = infragh.PRFile
	// PRFilePage aliases infragh.PRFilePage.
	PRFilePage = infragh.PRFilePage
	// PRDiff aliases infragh.PRDiff.
	PRDiff = infragh.PRDiff
	// CheckRun aliases infragh.CheckRun.
	CheckRun = infragh.CheckRun
	// PRChecksSummary aliases infragh.PRChecksSummary.
	PRChecksSummary = infragh.PRChecksSummary
	// CheckJobLog aliases infragh.CheckJobLog.
	CheckJobLog = infragh.CheckJobLog
	// PRReview aliases infragh.PRReview.
	PRReview = infragh.PRReview
	// PRReviewPage aliases infragh.PRReviewPage.
	PRReviewPage = infragh.PRReviewPage
	// PRThreadComment aliases infragh.PRThreadComment.
	PRThreadComment = infragh.PRThreadComment
	// PRThread aliases infragh.PRThread.
	PRThread = infragh.PRThread
	// PRThreadPage aliases infragh.PRThreadPage.
	PRThreadPage = infragh.PRThreadPage
	// Comment aliases infragh.Comment.
	Comment = infragh.Comment
	// CommentPage aliases infragh.CommentPage.
	CommentPage = infragh.CommentPage
	// CreatePRInput aliases infragh.CreatePRInput.
	CreatePRInput = infragh.CreatePRInput
	// UpdatePRPatch aliases infragh.UpdatePRPatch.
	UpdatePRPatch = infragh.UpdatePRPatch
	// MergePRInput aliases infragh.MergePRInput.
	MergePRInput = infragh.MergePRInput
	// MergePRResult aliases infragh.MergePRResult.
	MergePRResult = infragh.MergePRResult
	// AutoMergeInput aliases infragh.AutoMergeInput.
	AutoMergeInput = infragh.AutoMergeInput
	// ReviewDraftComment aliases infragh.ReviewDraftComment.
	ReviewDraftComment = infragh.ReviewDraftComment
	// SubmitReviewInput aliases infragh.SubmitReviewInput.
	SubmitReviewInput = infragh.SubmitReviewInput
	// RerunChecksInput aliases infragh.RerunChecksInput.
	RerunChecksInput = infragh.RerunChecksInput
	// GitHubIssue aliases infragh.Issue.
	GitHubIssue = infragh.Issue
	// ListIssueFilter aliases infragh.ListIssueFilter.
	ListIssueFilter = infragh.ListIssueFilter
	// GitHubIssuePage aliases infragh.IssuePage.
	GitHubIssuePage = infragh.IssuePage
	// CreateIssueInput aliases infragh.CreateIssueInput.
	CreateIssueInput = infragh.CreateIssueInput
	// UpdateIssuePatch aliases infragh.UpdateIssuePatch.
	UpdateIssuePatch = infragh.UpdateIssuePatch
	// ReactionGroup aliases infragh.ReactionGroup.
	ReactionGroup = infragh.ReactionGroup
	// RepoFileContent aliases infragh.RepoFileContent.
	RepoFileContent = infragh.RepoFileContent
	// Branch aliases infragh.Branch.
	Branch = infragh.Branch
	// BranchPage aliases infragh.BranchPage.
	BranchPage = infragh.BranchPage
	// ReviewerCandidate aliases infragh.ReviewerCandidate.
	ReviewerCandidate = infragh.ReviewerCandidate
	// ReviewerCandidatePage aliases infragh.ReviewerCandidatePage.
	ReviewerCandidatePage = infragh.ReviewerCandidatePage
	// UserPage aliases infragh.UserPage.
	UserPage = infragh.UserPage
	// ReferenceCandidate aliases infragh.ReferenceCandidate.
	ReferenceCandidate = infragh.ReferenceCandidate
	// ReferenceCandidatePage aliases infragh.ReferenceCandidatePage.
	ReferenceCandidatePage = infragh.ReferenceCandidatePage
	// SearchPRInput aliases infragh.SearchPRInput.
	SearchPRInput = infragh.SearchPRInput
	// PRFileViewedState aliases infragh.PRFileViewedState.
	PRFileViewedState = infragh.PRFileViewedState
	// PRViewedFilesPage aliases infragh.PRViewedFilesPage.
	PRViewedFilesPage = infragh.PRViewedFilesPage
	// PRFileViewedUpdate aliases infragh.PRFileViewedUpdate.
	PRFileViewedUpdate = infragh.PRFileViewedUpdate
	// PRTimelineItem aliases infragh.PRTimelineItem.
	PRTimelineItem = infragh.PRTimelineItem
	// PRTimelinePage aliases infragh.PRTimelinePage.
	PRTimelinePage = infragh.PRTimelinePage
	// DeleteBranchResult aliases infragh.DeleteBranchResult.
	DeleteBranchResult = infragh.DeleteBranchResult
)

// Re-exported enum constants.
const (
	LoginStatusStarting     = infragh.LoginStatusStarting
	LoginStatusAwaitingUser = infragh.LoginStatusAwaitingUser
	LoginStatusCompleted    = infragh.LoginStatusCompleted
	LoginStatusFailed       = infragh.LoginStatusFailed
	LoginStatusCancelled    = infragh.LoginStatusCancelled
	LoginStatusTimedOut     = infragh.LoginStatusTimedOut

	PRStatusOpen   = infragh.PRStatusOpen
	PRStatusMerged = infragh.PRStatusMerged
	PRStatusClosed = infragh.PRStatusClosed

	MergeabilityMergeable   = infragh.MergeabilityMergeable
	MergeabilityConflicting = infragh.MergeabilityConflicting
	MergeabilityBehind      = infragh.MergeabilityBehind
	MergeabilityBlocked     = infragh.MergeabilityBlocked
	MergeabilityUnknown     = infragh.MergeabilityUnknown

	MergeMethodMerge  = infragh.MergeMethodMerge
	MergeMethodSquash = infragh.MergeMethodSquash
	MergeMethodRebase = infragh.MergeMethodRebase

	ChecksStatusNone      = infragh.ChecksStatusNone
	ChecksStatusPending   = infragh.ChecksStatusPending
	ChecksStatusRunning   = infragh.ChecksStatusRunning
	ChecksStatusPassed    = infragh.ChecksStatusPassed
	ChecksStatusFailed    = infragh.ChecksStatusFailed
	ChecksStatusCancelled = infragh.ChecksStatusCancelled

	CheckKindCheckRun      = infragh.CheckKindCheckRun
	CheckKindStatusContext = infragh.CheckKindStatusContext

	ReviewStatusNone             = infragh.ReviewStatusNone
	ReviewStatusPending          = infragh.ReviewStatusPending
	ReviewStatusApproved         = infragh.ReviewStatusApproved
	ReviewStatusChangesRequested = infragh.ReviewStatusChangesRequested

	ReviewDecisionApproved         = infragh.ReviewDecisionApproved
	ReviewDecisionChangesRequested = infragh.ReviewDecisionChangesRequested
	ReviewDecisionCommented        = infragh.ReviewDecisionCommented
	ReviewDecisionDismissed        = infragh.ReviewDecisionDismissed

	ReviewEventApprove        = infragh.ReviewEventApprove
	ReviewEventRequestChanges = infragh.ReviewEventRequestChanges
	ReviewEventComment        = infragh.ReviewEventComment

	IssueStatusOpen   = infragh.IssueStatusOpen
	IssueStatusClosed = infragh.IssueStatusClosed

	IssueStatusReasonCompleted  = infragh.IssueStatusReasonCompleted
	IssueStatusReasonNotPlanned = infragh.IssueStatusReasonNotPlanned

	ReactionThumbsUp   = infragh.ReactionThumbsUp
	ReactionThumbsDown = infragh.ReactionThumbsDown
	ReactionLaugh      = infragh.ReactionLaugh
	ReactionHooray     = infragh.ReactionHooray
	ReactionConfused   = infragh.ReactionConfused
	ReactionHeart      = infragh.ReactionHeart
	ReactionRocket     = infragh.ReactionRocket
	ReactionEyes       = infragh.ReactionEyes

	FileViewedStateViewed    = infragh.FileViewedStateViewed
	FileViewedStateUnviewed  = infragh.FileViewedStateUnviewed
	FileViewedStateDismissed = infragh.FileViewedStateDismissed
)

// RemoteCandidate describes one Git remote parsed into a GitHub repository reference.
type RemoteCandidate struct {
	RemoteName string  `json:"remote_name"`
	RemoteURL  string  `json:"remote_url"`
	Repo       RepoRef `json:"repo"`
}

// LocalRepoResolution reports GitHub repositories resolved from a local Git directory.
type LocalRepoResolution struct {
	Path          string            `json:"path"`
	GitRoot       string            `json:"git_root"`
	CurrentBranch string            `json:"current_branch,omitempty"`
	Primary       *RepoRef          `json:"primary,omitempty"`
	Candidates    []RemoteCandidate `json:"candidates,omitempty"`
}

// FindPRByBranchInput locates the active pull request associated with a branch.
type FindPRByBranchInput struct {
	HeadBranch string
	BaseBranch string
	Status     string // "open" (default), "closed", "all"
}

// FindPRByBranchResult returns the matched pull request, if any.
type FindPRByBranchResult struct {
	Found       bool         `json:"found"`
	PullRequest *PullRequest `json:"pull_request,omitempty"`
}

// AuthService manages gh CLI authentication status and login flows.
type AuthService interface {
	GetAuthStatus(ctx context.Context) (AuthStatus, error)
	StartLogin(ctx context.Context, input StartLoginInput) (LoginSession, error)
	GetLoginSession(ctx context.Context, loginID string) (LoginSession, error)
	CancelLogin(ctx context.Context, loginID string) error
	LoginWithToken(ctx context.Context, host, token string) (AuthStatus, error)
	SwitchAccount(ctx context.Context, host, login string) (AuthStatus, error)
	Logout(ctx context.Context, host, login string) (AuthStatus, error)
	RefreshScopes(ctx context.Context, host string, scopes []string) (LoginSession, error)
}

// RepoService resolves local Git remotes and queries GitHub repository metadata.
type RepoService interface {
	ResolveLocalRepo(ctx context.Context, path string) (LocalRepoResolution, error)
	GetRepo(ctx context.Context, ref RepoRef, acct AccountSelector) (Repo, error)
	ListRepoLabels(ctx context.Context, ref RepoRef, acct AccountSelector, page PageInput) (LabelPage, error)
	ListRepoMilestones(ctx context.Context, ref RepoRef, acct AccountSelector, status string, page PageInput) (MilestonePage, error)
	GetRepoFileContent(ctx context.Context, ref RepoRef, acct AccountSelector, gitRef, path string, maxBytes int) (RepoFileContent, error)
	ListRepoBranches(ctx context.Context, ref RepoRef, acct AccountSelector, query, cursor string, limit int) (BranchPage, error)
	ListRepoReviewers(ctx context.Context, ref RepoRef, acct AccountSelector, prNumber int, query string, limit int) (ReviewerCandidatePage, error)
	ListRepoMentionables(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (UserPage, error)
	SearchRepoReferences(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (ReferenceCandidatePage, error)
}

// PullRequestService exposes validated pull request read and write operations.
type PullRequestService interface {
	ListPullRequests(ctx context.Context, ref RepoRef, acct AccountSelector, filter *ListPRFilter) (PullRequestPage, error)
	SearchPullRequests(ctx context.Context, acct AccountSelector, input *SearchPRInput) (PullRequestPage, error)
	FindPullRequestByBranch(ctx context.Context, ref RepoRef, acct AccountSelector, input FindPRByBranchInput) (FindPRByBranchResult, error)
	GetPullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (PullRequest, error)
	ListPRCommits(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (PRCommitPage, error)
	ListPRFiles(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (PRFilePage, error)
	GetPRDiff(ctx context.Context, ref RepoRef, acct AccountSelector, number int, maxBytes int) (PRDiff, error)
	ListPRChecks(ctx context.Context, ref RepoRef, acct AccountSelector, number int, headSHA string) (PRChecksSummary, error)
	GetCheckJobLog(ctx context.Context, ref RepoRef, acct AccountSelector, jobID int64, maxBytes int) (CheckJobLog, error)
	ListPRReviews(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (PRReviewPage, error)
	ListPRThreads(ctx context.Context, ref RepoRef, acct AccountSelector, number int, cursor string, limit int) (PRThreadPage, error)
	ListPRComments(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (CommentPage, error)
	ListPRViewedFiles(ctx context.Context, ref RepoRef, acct AccountSelector, number int, cursor string, limit int) (PRViewedFilesPage, error)
	ListPRTimeline(ctx context.Context, ref RepoRef, acct AccountSelector, number int, cursor string, limit int) (PRTimelinePage, error)

	CreatePullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, input *CreatePRInput) (PullRequest, error)
	UpdatePullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int, patch UpdatePRPatch) (PullRequest, error)
	SetPullRequestDraft(ctx context.Context, ref RepoRef, acct AccountSelector, number int, draft bool) (PullRequest, error)
	ClosePullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (PullRequest, error)
	ReopenPullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (PullRequest, error)
	MergePullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int, input MergePRInput) (MergePRResult, error)
	SetPullRequestAutoMerge(ctx context.Context, ref RepoRef, acct AccountSelector, number int, input AutoMergeInput) (PullRequest, error)
	UpdatePullRequestBranch(ctx context.Context, ref RepoRef, acct AccountSelector, number int, expectedHeadSHA string) error
	SubmitPRReview(ctx context.Context, ref RepoRef, acct AccountSelector, number int, input SubmitReviewInput) (PRReview, error)
	CreatePRComment(ctx context.Context, ref RepoRef, acct AccountSelector, number int, body string) (Comment, error)
	UpdatePRComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64, body string) (Comment, error)
	DeletePRComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64) error
	ReplyPRReviewThread(ctx context.Context, ref RepoRef, acct AccountSelector, number int, threadNativeRef, body string) (PRThreadComment, error)
	SetPRReviewThreadResolved(ctx context.Context, ref RepoRef, acct AccountSelector, threadNativeRef string, resolved bool) (PRThread, error)
	UpdatePRReviewComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentNativeRef, body string) (PRThreadComment, error)
	DeletePRReviewComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentNativeRef string) error
	SetPRFilesViewed(ctx context.Context, ref RepoRef, acct AccountSelector, number int, updates []PRFileViewedUpdate) ([]PRFileViewedState, error)
	AddReaction(ctx context.Context, ref RepoRef, acct AccountSelector, subjectNativeRef string, content ReactionContent) (ReactionGroup, error)
	RemoveReaction(ctx context.Context, ref RepoRef, acct AccountSelector, subjectNativeRef string, content ReactionContent) (ReactionGroup, error)
	DeletePRBranch(ctx context.Context, ref RepoRef, acct AccountSelector, number int, expectedHeadSHA string) (DeleteBranchResult, error)
	RevertPullRequest(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (PullRequest, error)
	RerunPRChecks(ctx context.Context, ref RepoRef, acct AccountSelector, input RerunChecksInput) error
}

// IssueService exposes validated GitHub issue read and write operations.
type IssueService interface {
	ListIssues(ctx context.Context, ref RepoRef, acct AccountSelector, filter *ListIssueFilter) (GitHubIssuePage, error)
	GetIssue(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (GitHubIssue, error)
	ListIssueComments(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (CommentPage, error)
	CreateIssue(ctx context.Context, ref RepoRef, acct AccountSelector, input *CreateIssueInput) (GitHubIssue, error)
	UpdateIssue(ctx context.Context, ref RepoRef, acct AccountSelector, number int, patch UpdateIssuePatch) (GitHubIssue, error)
	SetIssueLabels(ctx context.Context, ref RepoRef, acct AccountSelector, number int, labels []string) ([]Label, error)
	SetIssueAssignees(ctx context.Context, ref RepoRef, acct AccountSelector, number int, assignees []string) ([]User, error)
	CreateIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, number int, body string) (Comment, error)
	UpdateIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64, body string) (Comment, error)
	DeleteIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64) error
}
