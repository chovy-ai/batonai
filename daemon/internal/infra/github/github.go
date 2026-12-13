// Package github defines passive GitHub CLI authentication and GitHub REST/GraphQL API access.
package github

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// DefaultHost is the public GitHub hostname used when RepoRef.Host is empty.
const DefaultHost = "github.com"

// LoginStatus tracks the lifecycle of an in-app `gh auth login` session.
type LoginStatus string

// Login session lifecycle values.
const (
	LoginStatusStarting     LoginStatus = "starting"
	LoginStatusAwaitingUser LoginStatus = "awaiting_user"
	LoginStatusCompleted    LoginStatus = "completed"
	LoginStatusFailed       LoginStatus = "failed"
	LoginStatusCancelled    LoginStatus = "cancelled"
	LoginStatusTimedOut     LoginStatus = "timed_out"
)

// PRStatus identifies a pull request lifecycle state.
type PRStatus string

// Pull request status values.
const (
	PRStatusOpen   PRStatus = "open"
	PRStatusMerged PRStatus = "merged"
	PRStatusClosed PRStatus = "closed"
)

// Mergeability describes whether a pull request can be merged cleanly.
type Mergeability string

// Pull request mergeability values.
const (
	MergeabilityMergeable   Mergeability = "mergeable"
	MergeabilityConflicting Mergeability = "conflicting"
	MergeabilityBehind      Mergeability = "behind"
	MergeabilityBlocked     Mergeability = "blocked"
	MergeabilityUnknown     Mergeability = "unknown"
)

// MergeMethod specifies how GitHub merges a pull request.
type MergeMethod string

// Pull request merge method values.
const (
	MergeMethodMerge  MergeMethod = "merge"
	MergeMethodSquash MergeMethod = "squash"
	MergeMethodRebase MergeMethod = "rebase"
)

// ChecksStatus summarizes all check runs and commit statuses for a pull request head commit.
type ChecksStatus string

// Aggregate CI check status values.
const (
	ChecksStatusNone      ChecksStatus = "none"
	ChecksStatusPending   ChecksStatus = "pending"
	ChecksStatusRunning   ChecksStatus = "running"
	ChecksStatusPassed    ChecksStatus = "passed"
	ChecksStatusFailed    ChecksStatus = "failed"
	ChecksStatusCancelled ChecksStatus = "cancelled"
)

// CheckKind distinguishes GitHub Check Runs from legacy Commit Statuses.
type CheckKind string

// Check item kind values.
const (
	CheckKindCheckRun      CheckKind = "check_run"
	CheckKindStatusContext CheckKind = "status_context"
)

// ReviewStatus summarizes the overall review decision on a pull request.
type ReviewStatus string

// Pull request review status values.
const (
	ReviewStatusNone             ReviewStatus = "none"
	ReviewStatusPending          ReviewStatus = "pending"
	ReviewStatusApproved         ReviewStatus = "approved"
	ReviewStatusChangesRequested ReviewStatus = "changes_requested"
)

// ReviewDecision describes the outcome of one submitted pull request review.
type ReviewDecision string

// Review decision values.
const (
	ReviewDecisionApproved         ReviewDecision = "approved"
	ReviewDecisionChangesRequested ReviewDecision = "changes_requested"
	ReviewDecisionCommented        ReviewDecision = "commented"
	ReviewDecisionDismissed        ReviewDecision = "dismissed"
)

// ReviewEvent specifies the action when submitting a pull request review.
type ReviewEvent string

// Submit-review event values.
const (
	ReviewEventApprove        ReviewEvent = "approve"
	ReviewEventRequestChanges ReviewEvent = "request_changes"
	ReviewEventComment        ReviewEvent = "comment"
)

// IssueStatus identifies a GitHub issue lifecycle state.
type IssueStatus string

// GitHub issue status values.
const (
	IssueStatusOpen   IssueStatus = "open"
	IssueStatusClosed IssueStatus = "closed"
)

// IssueStatusReason explains why a GitHub issue was closed.
type IssueStatusReason string

// GitHub issue close reason values.
const (
	IssueStatusReasonCompleted  IssueStatusReason = "completed"
	IssueStatusReasonNotPlanned IssueStatusReason = "not_planned"
)

// ReactionContent identifies one supported GitHub reaction emoji.
type ReactionContent string

// GitHub reaction content values.
const (
	ReactionThumbsUp   ReactionContent = "thumbs_up"
	ReactionThumbsDown ReactionContent = "thumbs_down"
	ReactionLaugh      ReactionContent = "laugh"
	ReactionHooray     ReactionContent = "hooray"
	ReactionConfused   ReactionContent = "confused"
	ReactionHeart      ReactionContent = "heart"
	ReactionRocket     ReactionContent = "rocket"
	ReactionEyes       ReactionContent = "eyes"
)

// FileViewedState describes whether the authenticated viewer has marked a PR file as viewed.
type FileViewedState string

// PR file viewed state values.
const (
	FileViewedStateViewed    FileViewedState = "viewed"
	FileViewedStateUnviewed  FileViewedState = "unviewed"
	FileViewedStateDismissed FileViewedState = "dismissed"
)

var (
	// ErrGHNotInstalled reports that the gh CLI binary cannot be located in PATH.
	ErrGHNotInstalled = errs.New(210001, "gh_not_installed", "gh CLI is not installed")
	// ErrGHNotAuthenticated reports that no authenticated gh account is available for the target host.
	ErrGHNotAuthenticated = errs.New(210002, "gh_not_authenticated", "not authenticated with GitHub via gh CLI")
	// ErrGHTokenExpired reports that the GitHub token was rejected with 401 even after refreshing from gh.
	ErrGHTokenExpired = errs.New(210003, "gh_token_expired", "GitHub token is expired or revoked")
	// ErrGHInsufficientScope reports that the authenticated token lacks a required OAuth scope.
	ErrGHInsufficientScope = errs.New(210004, "gh_insufficient_scope", "GitHub token lacks required OAuth scope")
	// ErrGHCLIFailed reports an unexpected gh CLI execution failure.
	ErrGHCLIFailed = errs.New(210005, "gh_cli_failed", "gh CLI command failed")
	// ErrGHLoginInProgress reports that a login session for the same host is already active.
	ErrGHLoginInProgress = errs.New(210006, "gh_login_in_progress", "GitHub login is already in progress for this host")
	// ErrGHLoginNotFound reports an unknown login session identifier.
	ErrGHLoginNotFound = errs.New(210007, "gh_login_not_found", "GitHub login session not found")
	// ErrGHLoginFailed reports a failed or timed-out gh auth login session.
	ErrGHLoginFailed = errs.New(210008, "gh_login_failed", "GitHub login failed")
	// ErrRateLimited reports that the GitHub primary rate limit was exhausted.
	ErrRateLimited = errs.New(210009, "github_rate_limited", "GitHub API rate limit exceeded")
	// ErrSecondaryRateLimited reports that GitHub rejected the request with a secondary rate limit.
	ErrSecondaryRateLimited = errs.New(210010, "github_secondary_rate_limited", "GitHub API secondary rate limit exceeded")
	// ErrNetworkError reports a transport, TLS, DNS, or timeout error reaching GitHub.
	ErrNetworkError = errs.New(210011, "github_network_error", "failed to reach GitHub API")
	// ErrUpstreamError reports an unexpected GitHub 5xx or unmapped API error response.
	ErrUpstreamError = errs.New(210012, "github_upstream_error", "unexpected GitHub API error")
)

// APIError captures structured upstream GitHub HTTP/GraphQL errors so upper modules can
// map domain-specific 404/409/403/422 responses without inspecting raw HTTP status codes.
type APIError struct {
	StatusCode int
	Kind       string // "not_found", "permission_denied", "conflict", "head_mismatch", "validation"
	Message    string
}

// Error formats the upstream GitHub API error.
func (e *APIError) Error() string {
	if e.Message != "" {
		return fmt.Sprintf("github api %s (%d): %s", e.Kind, e.StatusCode, e.Message)
	}
	return fmt.Sprintf("github api %s (%d)", e.Kind, e.StatusCode)
}

// RepoRef uniquely identifies a GitHub repository on a host.
type RepoRef struct {
	Host  string `json:"host"`
	Owner string `json:"owner"`
	Repo  string `json:"repo"`
}

// AccountSelector optionally selects a specific logged-in account on RepoRef.Host.
type AccountSelector struct {
	Login string `json:"account_login,omitempty"`
}

// AuthAccount describes one account reported by `gh auth status`.
type AuthAccount struct {
	Host        string   `json:"host"`
	Login       string   `json:"login"`
	Active      bool     `json:"active"`
	Status      string   `json:"status"`
	GitProtocol string   `json:"git_protocol,omitempty"`
	Scopes      []string `json:"scopes,omitempty"`
	TokenSource string   `json:"token_source,omitempty"`
}

// AuthStatus summarizes gh CLI availability and all authenticated accounts.
type AuthStatus struct {
	Installed bool          `json:"installed"`
	GHVersion string        `json:"gh_version,omitempty"`
	Accounts  []AuthAccount `json:"accounts,omitempty"`
}

// StartLoginInput configures an in-app `gh auth login --web` session.
type StartLoginInput struct {
	Host   string
	Scopes []string
}

// LoginSession represents the state of an in-app `gh auth login` execution.
type LoginSession struct {
	ID              string      `json:"login_id"`
	Host            string      `json:"host"`
	Status          LoginStatus `json:"status"`
	OneTimeCode     string      `json:"one_time_code,omitempty"`
	VerificationURL string      `json:"verification_url,omitempty"`
	Login           string      `json:"login,omitempty"`
	ErrorMsg        string      `json:"error_msg,omitempty"`
	CreatedAt       time.Time   `json:"created_at"`
	UpdatedAt       time.Time   `json:"updated_at"`
}

// User represents a GitHub user account.
type User struct {
	Login     string `json:"login"`
	AvatarURL string `json:"avatar_url,omitempty"`
	HTMLURL   string `json:"html_url,omitempty"`
	Name      string `json:"name,omitempty"`
	Type      string `json:"type,omitempty"`
}

// ReactionGroup summarizes reactions of one emoji type on a GitHub subject.
type ReactionGroup struct {
	Content          ReactionContent `json:"content"`
	TotalCount       int             `json:"total_count"`
	ViewerHasReacted bool            `json:"viewer_has_reacted"`
	SampleLogins     []string        `json:"sample_logins,omitempty"`
}

// Label describes a GitHub repository label.
type Label struct {
	Name        string `json:"name"`
	Color       string `json:"color"`
	Description string `json:"description,omitempty"`
}

// Milestone describes a GitHub repository milestone.
type Milestone struct {
	Number      int        `json:"number"`
	Title       string     `json:"title"`
	Description string     `json:"description,omitempty"`
	Status      string     `json:"status"`
	DueAt       *time.Time `json:"due_at,omitempty"`
}

// RepoPermissions summarizes the authenticated user's access level on a repository.
type RepoPermissions struct {
	Admin    bool `json:"admin"`
	Maintain bool `json:"maintain"`
	Push     bool `json:"push"`
	Triage   bool `json:"triage"`
	Pull     bool `json:"pull"`
}

// Repo holds metadata for one GitHub repository.
type Repo struct {
	Host               string          `json:"host"`
	Owner              string          `json:"owner"`
	Name               string          `json:"name"`
	FullName           string          `json:"full_name"`
	NativeRef          string          `json:"native_ref"`
	HTMLURL            string          `json:"html_url"`
	Description        string          `json:"description,omitempty"`
	DefaultBranch      string          `json:"default_branch"`
	IsPrivate          bool            `json:"is_private"`
	IsArchived         bool            `json:"is_archived"`
	Permissions        RepoPermissions `json:"permissions"`
	MergeCommitAllowed bool            `json:"merge_commit_allowed"`
	SquashMergeAllowed bool            `json:"squash_merge_allowed"`
	RebaseMergeAllowed bool            `json:"rebase_merge_allowed"`
	AutoMergeAllowed   bool            `json:"auto_merge_allowed"`
	ViewerPermission   string          `json:"viewer_permission,omitempty"`
}

// RepoFileContent holds text metadata for one repository file at a specific ref.
type RepoFileContent struct {
	Path      string `json:"path"`
	Ref       string `json:"ref"`
	Content   string `json:"content"`
	IsBinary  bool   `json:"is_binary"`
	Truncated bool   `json:"truncated"`
	ByteSize  int64  `json:"byte_size"`
}

// Branch describes one Git branch on a GitHub repository.
type Branch struct {
	Name        string `json:"name"`
	HeadSHA     string `json:"head_sha"`
	IsDefault   bool   `json:"is_default"`
	IsProtected bool   `json:"is_protected"`
}

// BranchPage is a page of repository branches.
type BranchPage struct {
	Branches []Branch `json:"branches"`
	PageInfo PageInfo `json:"page_info"`
}

// ReviewerCandidate describes one user, bot, or team that can be requested to review a PR.
type ReviewerCandidate struct {
	Kind             string `json:"kind"` // "user", "bot", "team"
	Login            string `json:"login"`
	DisplayName      string `json:"display_name,omitempty"`
	AvatarURL        string `json:"avatar_url,omitempty"`
	AlreadyRequested bool   `json:"already_requested"`
}

// ReviewerCandidatePage is a page of reviewer candidates.
type ReviewerCandidatePage struct {
	Candidates []ReviewerCandidate `json:"candidates"`
	PageInfo   PageInfo            `json:"page_info"`
}

// UserPage is a page of GitHub users.
type UserPage struct {
	Users    []User   `json:"users"`
	PageInfo PageInfo `json:"page_info"`
}

// ReferenceCandidate describes one issue or pull request matching a `#` reference search.
type ReferenceCandidate struct {
	Kind   string `json:"kind"` // "issue", "pull_request"
	Number int    `json:"number"`
	Title  string `json:"title"`
	Status string `json:"status"` // "open", "closed", "merged"
}

// ReferenceCandidatePage is a page of `#` reference candidates.
type ReferenceCandidatePage struct {
	Candidates []ReferenceCandidate `json:"candidates"`
	PageInfo   PageInfo             `json:"page_info"`
}

// PageInput specifies REST page-number pagination.
type PageInput struct {
	Page    int
	PerPage int
}

// PageInfo describes pagination metadata returned by list endpoints.
type PageInfo struct {
	NextPage    int    `json:"next_page,omitempty"`
	EndCursor   string `json:"end_cursor,omitempty"`
	HasNextPage bool   `json:"has_next_page"`
	TotalCount  int    `json:"total_count,omitempty"`
}

// LabelPage is a page of repository labels.
type LabelPage struct {
	Labels   []Label  `json:"labels"`
	PageInfo PageInfo `json:"page_info"`
}

// MilestonePage is a page of repository milestones.
type MilestonePage struct {
	Milestones []Milestone `json:"milestones"`
	PageInfo   PageInfo    `json:"page_info"`
}

// PullRequest holds aggregated state for one GitHub pull request.
type PullRequest struct {
	Host                  string          `json:"host"`
	Owner                 string          `json:"owner"`
	Repo                  string          `json:"repo"`
	Number                int             `json:"number"`
	NativeRef             string          `json:"native_ref"`
	HTMLURL               string          `json:"html_url"`
	Title                 string          `json:"title"`
	Body                  string          `json:"body"`
	Author                User            `json:"author"`
	Status                PRStatus        `json:"status"`
	IsDraft               bool            `json:"is_draft"`
	BaseBranch            string          `json:"base_branch"`
	HeadBranch            string          `json:"head_branch"`
	HeadSHA               string          `json:"head_sha"`
	Additions             int             `json:"additions"`
	Deletions             int             `json:"deletions"`
	ChangedFiles          int             `json:"changed_files"`
	Mergeability          Mergeability    `json:"mergeability"`
	MergeStateStatus      string          `json:"merge_state_status,omitempty"`
	AutoMergeMethod       MergeMethod     `json:"auto_merge_method,omitempty"`
	ChecksStatus          ChecksStatus    `json:"checks_status"`
	ReviewStatus          ReviewStatus    `json:"review_status"`
	UnresolvedThreadCount int             `json:"unresolved_thread_count"`
	CommentCount          int             `json:"comment_count"`
	Labels                []Label         `json:"labels,omitempty"`
	Assignees             []User          `json:"assignees,omitempty"`
	RequestedReviewers    []User          `json:"requested_reviewers,omitempty"`
	MergedAt              *time.Time      `json:"merged_at,omitempty"`
	ClosedAt              *time.Time      `json:"closed_at,omitempty"`
	CreatedAt             time.Time       `json:"created_at"`
	UpdatedAt             time.Time       `json:"updated_at"`
	ViewerCanUpdate       bool            `json:"viewer_can_update"`
	ViewerDidAuthor       bool            `json:"viewer_did_author"`
	ViewerCanUpdateBranch bool            `json:"viewer_can_update_branch"`
	BehindBy              int             `json:"behind_by"`
	HeadBranchDeletable   bool            `json:"head_branch_deletable"`
	IsCrossRepository     bool            `json:"is_cross_repository"`
	HeadRepoOwner         string          `json:"head_repo_owner,omitempty"`
	MergedBy              *User           `json:"merged_by,omitempty"`
	ReactionGroups        []ReactionGroup `json:"reaction_groups,omitempty"`
}

// ListPRFilter selects pull requests to list.
type ListPRFilter struct {
	Status       string // "open", "closed", "all"
	HeadBranch   string // optional "owner:branch" or "branch"
	BaseBranch   string
	Sort         string // "created", "updated", "popularity", "long-running"
	Direction    string // "asc", "desc"
	Page         PageInput
	IncludeStats bool
	Cursor       string
}

// SearchPRInput configures cross-repository or account-scoped pull request search.
type SearchPRInput struct {
	Host         string
	Repos        []RepoRef
	Status       string // "open", "closed", "merged", "all"
	Involvement  string // "", "all", "authored", "review_requested", "involved"
	Author       string
	Labels       []string
	ReviewStatus string
	Draft        string // "", "all", "draft", "ready"
	Query        string
	Sort         string // "updated", "created"
	Direction    string // "desc", "asc"
	IncludeStats bool
	Cursor       string
	Limit        int
}

// PullRequestPage is a page of pull requests.
type PullRequestPage struct {
	PullRequests []PullRequest `json:"pull_requests"`
	PageInfo     PageInfo      `json:"page_info"`
}

// PRCommit describes one commit on a pull request.
type PRCommit struct {
	SHA         string    `json:"sha"`
	Message     string    `json:"message"`
	AuthorName  string    `json:"author_name"`
	AuthorLogin string    `json:"author_login,omitempty"`
	HTMLURL     string    `json:"html_url,omitempty"`
	CommittedAt time.Time `json:"committed_at"`
}

// PRCommitPage is a page of pull request commits.
type PRCommitPage struct {
	Commits  []PRCommit `json:"commits"`
	PageInfo PageInfo   `json:"page_info"`
}

// PRFile describes one file modified in a pull request.
type PRFile struct {
	Filename         string `json:"filename"`
	PreviousFilename string `json:"previous_filename,omitempty"`
	Status           string `json:"status"`
	Additions        int    `json:"additions"`
	Deletions        int    `json:"deletions"`
	Changes          int    `json:"changes"`
	Patch            string `json:"patch,omitempty"`
}

// PRFilePage is a page of modified pull request files.
type PRFilePage struct {
	Files    []PRFile `json:"files"`
	PageInfo PageInfo `json:"page_info"`
}

// PRDiff contains raw unified diff text for a pull request.
type PRDiff struct {
	Diff      string `json:"diff"`
	Truncated bool   `json:"truncated"`
}

// CheckRun represents one GitHub Check Run or Commit Status item.
type CheckRun struct {
	Kind          CheckKind  `json:"kind"`
	NativeRef     string     `json:"native_ref"`
	JobID         int64      `json:"job_id,omitempty"`
	CheckSuiteID  int64      `json:"check_suite_id,omitempty"`
	WorkflowRunID int64      `json:"workflow_run_id,omitempty"`
	Name          string     `json:"name"`
	WorkflowName  string     `json:"workflow_name,omitempty"`
	Status        string     `json:"status"`
	Conclusion    string     `json:"conclusion,omitempty"`
	DetailsURL    string     `json:"details_url,omitempty"`
	Description   string     `json:"description,omitempty"`
	IsRequired    bool       `json:"is_required"`
	StartedAt     *time.Time `json:"started_at,omitempty"`
	CompletedAt   *time.Time `json:"completed_at,omitempty"`
}

// PRChecksSummary aggregates all check items for a commit SHA.
type PRChecksSummary struct {
	HeadSHA      string       `json:"head_sha"`
	ChecksStatus ChecksStatus `json:"checks_status"`
	Checks       []CheckRun   `json:"checks"`
}

// CheckJobLog holds downloaded Actions job log output.
type CheckJobLog struct {
	JobID     int64  `json:"job_id"`
	Content   string `json:"content"`
	Truncated bool   `json:"truncated"`
}

// PRReview describes one pull request review.
type PRReview struct {
	NativeRef      string          `json:"native_ref"`
	ID             int64           `json:"id"`
	Author         User            `json:"author"`
	Decision       ReviewDecision  `json:"decision"`
	Body           string          `json:"body"`
	CommitSHA      string          `json:"commit_sha,omitempty"`
	HTMLURL        string          `json:"html_url,omitempty"`
	SubmittedAt    *time.Time      `json:"submitted_at,omitempty"`
	IsMinimized    bool            `json:"is_minimized"`
	ReactionGroups []ReactionGroup `json:"reaction_groups,omitempty"`
}

// PRReviewPage is a page of pull request reviews.
type PRReviewPage struct {
	Reviews  []PRReview `json:"reviews"`
	PageInfo PageInfo   `json:"page_info"`
}

// PRThreadComment describes one inline comment inside a review thread.
type PRThreadComment struct {
	NativeRef      string          `json:"native_ref"`
	ID             int64           `json:"id,omitempty"`
	Author         User            `json:"author"`
	Body           string          `json:"body"`
	HTMLURL        string          `json:"html_url,omitempty"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
	IsMinimized    bool            `json:"is_minimized"`
	ReactionGroups []ReactionGroup `json:"reaction_groups,omitempty"`
}

// PRThread describes one inline code review thread.
type PRThread struct {
	NativeRef         string            `json:"native_ref"`
	Path              string            `json:"path"`
	Line              int               `json:"line,omitempty"`
	Side              string            `json:"side,omitempty"`
	OriginalLine      int               `json:"original_line,omitempty"`
	StartLine         int               `json:"start_line,omitempty"`
	StartSide         string            `json:"start_side,omitempty"`
	OriginalStartLine int               `json:"original_start_line,omitempty"`
	DiffHunk          string            `json:"diff_hunk,omitempty"`
	CommitID          string            `json:"commit_id,omitempty"`
	IsResolved        bool              `json:"is_resolved"`
	IsOutdated        bool              `json:"is_outdated"`
	Comments          []PRThreadComment `json:"comments"`
}

// PRThreadPage is a cursor-paginated list of inline review threads.
type PRThreadPage struct {
	Threads  []PRThread `json:"threads"`
	PageInfo PageInfo   `json:"page_info"`
}

// Comment describes an issue or pull request timeline comment.
type Comment struct {
	ID             int64           `json:"id"`
	NativeRef      string          `json:"native_ref"`
	Author         User            `json:"author"`
	Body           string          `json:"body"`
	HTMLURL        string          `json:"html_url,omitempty"`
	CreatedAt      time.Time       `json:"created_at"`
	UpdatedAt      time.Time       `json:"updated_at"`
	IsMinimized    bool            `json:"is_minimized"`
	ReactionGroups []ReactionGroup `json:"reaction_groups,omitempty"`
}

// PRFileViewedState records the viewer's viewed state for one file in a pull request.
type PRFileViewedState struct {
	Path        string          `json:"path"`
	ViewedState FileViewedState `json:"viewed_state"`
}

// PRViewedFilesPage is a cursor-paginated list of PR file viewed states.
type PRViewedFilesPage struct {
	Files    []PRFileViewedState `json:"files"`
	PageInfo PageInfo            `json:"page_info"`
}

// PRFileViewedUpdate toggles the viewed state for one file path.
type PRFileViewedUpdate struct {
	Path   string
	Viewed bool
}

// PRTimelineItem describes one structured event on a pull request timeline.
type PRTimelineItem struct {
	NativeRef        string    `json:"native_ref"`
	Kind             string    `json:"kind"`
	Actor            User      `json:"actor"`
	CreatedAt        time.Time `json:"created_at"`
	Label            *Label    `json:"label,omitempty"`
	PreviousTitle    string    `json:"previous_title,omitempty"`
	CurrentTitle     string    `json:"current_title,omitempty"`
	BeforeSHA        string    `json:"before_sha,omitempty"`
	AfterSHA         string    `json:"after_sha,omitempty"`
	PreviousBase     string    `json:"previous_base,omitempty"`
	CurrentBase      string    `json:"current_base,omitempty"`
	TargetUser       *User     `json:"target_user,omitempty"`
	DismissalMessage string    `json:"dismissal_message,omitempty"`
	ReviewNativeRef  string    `json:"review_native_ref,omitempty"`
}

// PRTimelinePage is a cursor-paginated list of PR timeline events.
type PRTimelinePage struct {
	Items    []PRTimelineItem `json:"items"`
	PageInfo PageInfo         `json:"page_info"`
}

// DeleteBranchResult reports the outcome of deleting a pull request head branch.
type DeleteBranchResult struct {
	Deleted bool   `json:"deleted"`
	Branch  string `json:"branch"`
}

// CommentPage is a page of issue or pull request comments.
type CommentPage struct {
	Comments []Comment `json:"comments"`
	PageInfo PageInfo  `json:"page_info"`
}

// CreatePRInput creates a new pull request.
type CreatePRInput struct {
	Title               string
	Body                string
	HeadBranch          string
	BaseBranch          string
	Draft               bool
	MaintainerCanModify *bool
	Labels              []string
	Assignees           []string
	Reviewers           []string
}

// UpdatePRPatch updates mutable pull request metadata.
type UpdatePRPatch struct {
	Title      *string
	Body       *string
	BaseBranch *string
	Labels     *[]string
	Assignees  *[]string
	Reviewers  *[]string
}

// MergePRInput configures merging a pull request.
type MergePRInput struct {
	Method          MergeMethod
	CommitTitle     string
	CommitMessage   string
	ExpectedHeadSHA string
	DeleteBranch    bool
}

// MergePRResult reports the outcome of merging a pull request.
type MergePRResult struct {
	Merged  bool   `json:"merged"`
	SHA     string `json:"sha,omitempty"`
	Message string `json:"message,omitempty"`
}

// AutoMergeInput enables or disables GitHub auto-merge on a pull request.
type AutoMergeInput struct {
	Enabled       bool
	Method        MergeMethod
	CommitTitle   string
	CommitMessage string
}

// ReviewDraftComment specifies one inline comment attached to a review submission.
type ReviewDraftComment struct {
	Path      string
	Line      int
	Side      string
	Body      string
	StartLine int
	StartSide string
}

// SubmitReviewInput submits a pull request review.
type SubmitReviewInput struct {
	Event     ReviewEvent
	Body      string
	CommitSHA string
	Comments  []ReviewDraftComment
}

// RerunChecksInput triggers a rerun of failed jobs or a workflow/check suite.
type RerunChecksInput struct {
	WorkflowRunID int64
	CheckSuiteID  int64
	FailedOnly    bool
}

// Issue holds metadata for one GitHub issue.
type Issue struct {
	Host         string            `json:"host"`
	Owner        string            `json:"owner"`
	Repo         string            `json:"repo"`
	Number       int               `json:"number"`
	NativeRef    string            `json:"native_ref"`
	HTMLURL      string            `json:"html_url"`
	Title        string            `json:"title"`
	Body         string            `json:"body"`
	Author       User              `json:"author"`
	Status       IssueStatus       `json:"status"`
	StatusReason IssueStatusReason `json:"status_reason,omitempty"`
	Labels       []Label           `json:"labels,omitempty"`
	Assignees    []User            `json:"assignees,omitempty"`
	Milestone    *Milestone        `json:"milestone,omitempty"`
	CommentCount int               `json:"comment_count"`
	ClosedAt     *time.Time        `json:"closed_at,omitempty"`
	CreatedAt    time.Time         `json:"created_at"`
	UpdatedAt    time.Time         `json:"updated_at"`
}

// ListIssueFilter selects GitHub issues to list.
type ListIssueFilter struct {
	Status    string // "open", "closed", "all"
	Labels    []string
	Assignee  string
	Creator   string
	Milestone string
	Sort      string // "created", "updated", "comments"
	Direction string // "asc", "desc"
	Page      PageInput
}

// IssuePage is a page of GitHub issues.
type IssuePage struct {
	Issues   []Issue  `json:"issues"`
	PageInfo PageInfo `json:"page_info"`
}

// CreateIssueInput creates a GitHub issue.
type CreateIssueInput struct {
	Title     string
	Body      string
	Labels    []string
	Assignees []string
	Milestone *int
}

// UpdateIssuePatch updates a GitHub issue.
type UpdateIssuePatch struct {
	Title          *string
	Body           *string
	Status         *IssueStatus
	StatusReason   *IssueStatusReason
	Labels         *[]string
	Assignees      *[]string
	Milestone      *int
	ClearMilestone bool
}

// Service exposes passive GitHub CLI authentication and GitHub API operations.
// All methods reject invocation inside an active SQLite write transaction.
//
//go:generate go tool mockgen -destination=githubtest/mock.go -package=githubtest github.com/chovy-ai/batonai/daemon/internal/infra/github Service
type Service interface {
	// Auth operations via gh CLI.
	GetAuthStatus(ctx context.Context) (AuthStatus, error)
	StartLogin(ctx context.Context, input StartLoginInput, onUpdate func(LoginSession)) (LoginSession, error)
	GetLoginSession(ctx context.Context, loginID string) (LoginSession, error)
	CancelLogin(ctx context.Context, loginID string) error
	LoginWithToken(ctx context.Context, host, token string) (AuthStatus, error)
	SwitchAccount(ctx context.Context, host, login string) (AuthStatus, error)
	Logout(ctx context.Context, host, login string) (AuthStatus, error)
	RefreshScopes(ctx context.Context, host string, scopes []string, onUpdate func(LoginSession)) (LoginSession, error)

	// Repository queries.
	GetRepo(ctx context.Context, ref RepoRef, acct AccountSelector) (Repo, error)
	ListRepoLabels(ctx context.Context, ref RepoRef, acct AccountSelector, page PageInput) (LabelPage, error)
	ListRepoMilestones(ctx context.Context, ref RepoRef, acct AccountSelector, status string, page PageInput) (MilestonePage, error)
	GetRepoFileContent(ctx context.Context, ref RepoRef, acct AccountSelector, gitRef, path string, maxBytes int) (RepoFileContent, error)
	ListRepoBranches(ctx context.Context, ref RepoRef, acct AccountSelector, query, cursor string, limit int) (BranchPage, error)
	ListRepoReviewers(ctx context.Context, ref RepoRef, acct AccountSelector, prNumber int, query string, limit int) (ReviewerCandidatePage, error)
	ListRepoMentionables(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (UserPage, error)
	SearchRepoReferences(ctx context.Context, ref RepoRef, acct AccountSelector, query string, limit int) (ReferenceCandidatePage, error)

	// Pull request reads.
	ListPullRequests(ctx context.Context, ref RepoRef, acct AccountSelector, filter *ListPRFilter) (PullRequestPage, error)
	SearchPullRequests(ctx context.Context, acct AccountSelector, input *SearchPRInput) (PullRequestPage, error)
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

	// Pull request mutations.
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

	// GitHub issue reads and mutations.
	ListIssues(ctx context.Context, ref RepoRef, acct AccountSelector, filter *ListIssueFilter) (IssuePage, error)
	GetIssue(ctx context.Context, ref RepoRef, acct AccountSelector, number int) (Issue, error)
	ListIssueComments(ctx context.Context, ref RepoRef, acct AccountSelector, number int, page PageInput) (CommentPage, error)
	CreateIssue(ctx context.Context, ref RepoRef, acct AccountSelector, input *CreateIssueInput) (Issue, error)
	UpdateIssue(ctx context.Context, ref RepoRef, acct AccountSelector, number int, patch UpdateIssuePatch) (Issue, error)
	SetIssueLabels(ctx context.Context, ref RepoRef, acct AccountSelector, number int, labels []string) ([]Label, error)
	SetIssueAssignees(ctx context.Context, ref RepoRef, acct AccountSelector, number int, assignees []string) ([]User, error)
	CreateIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, number int, body string) (Comment, error)
	UpdateIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64, body string) (Comment, error)
	DeleteIssueComment(ctx context.Context, ref RepoRef, acct AccountSelector, commentID int64) error
}
