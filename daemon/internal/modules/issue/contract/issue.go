// Package contract defines public types, error codes, and service interfaces for modules/issue.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// StatusCategory groups issue statuses into four canonical lifecycle buckets.
type StatusCategory string

// Canonical issue status categories.
const (
	CategoryUnstarted StatusCategory = "unstarted"
	CategoryStarted   StatusCategory = "started"
	CategoryDone      StatusCategory = "done"
	CategoryClosed    StatusCategory = "closed"
)

// Built-in issue status keys.
const (
	StatusBacklog    = "backlog"
	StatusTodo       = "todo"
	StatusInProgress = "in_progress"
	StatusInReview   = "in_review"
	StatusBlocked    = "blocked"
	StatusDone       = "done"
	StatusCancelled  = "cancelled"
)

// Priority identifies an issue priority level.
type Priority string

// Issue priority values.
const (
	PriorityUrgent Priority = "urgent"
	PriorityHigh   Priority = "high"
	PriorityMedium Priority = "medium"
	PriorityLow    Priority = "low"
	PriorityNone   Priority = "none"
)

// ActorKind identifies who created, authored, or triggered an action.
type ActorKind string

// Issue actor kinds.
const (
	ActorKindUser   ActorKind = "user"
	ActorKindAgent  ActorKind = "agent"
	ActorKindSystem ActorKind = "system"
)

// AssigneeKind identifies whether an issue is assigned to a human user or an agent.
type AssigneeKind string

// Issue assignee kinds.
const (
	AssigneeKindUser  AssigneeKind = "user"
	AssigneeKindAgent AssigneeKind = "agent"
)

// Stream topics and event type constants for issue updates.
const (
	TopicIssues          = "issues"
	TopicIssuePrefix     = "issue:"
	TopicIssueTaskPrefix = "issue_task:"
	PushIssueSummaries   = "issue.summaries"
	PushIssueDeleted     = "issue.deleted"
	PushIssueUpdated     = "issue.updated"
	PushCommentCreated   = "issue_comment.created"
	PushCommentUpdated   = "issue_comment.updated"
	PushCommentDeleted   = "issue_comment.deleted"
	PushActivityCreated  = "issue_activity.created"
	PushTaskUpdated      = "issue_task.updated"
	PushTaskEvents       = "issue_task.events"
)

// Activity action constants stored in issue_activity.action.
const (
	ActionIssueCreated    = "issue.created"
	ActionIssueUpdated    = "issue.updated"
	ActionStatusChanged   = "status.changed"
	ActionAssigneeChanged = "assignee.changed"
	ActionIssueArchived   = "issue.archived"
	ActionIssueRestored   = "issue.restored"
	ActionTaskQueued      = "task.queued"
	ActionTaskStarted     = "task.started"
	ActionTaskCompleted   = "task.completed"
	ActionTaskFailed      = "task.failed"
	ActionTaskCancelled   = "task.cancelled"
	ActionCommentAdded    = "comment.added"
)

var (
	// ErrIssueNotFound reports a missing issue identifier.
	ErrIssueNotFound = errs.New(207001, "issue_not_found", "issue not found")
	// ErrIssueArchived reports a mutation or execution attempted on an archived issue.
	ErrIssueArchived = errs.New(207002, "issue_archived", "issue is archived")
	// ErrIssueConflict reports a revision mismatch on optimistic-lock update.
	ErrIssueConflict = errs.New(207003, "issue_conflict", "issue revision conflict")
	// ErrInvalidIssueTitle reports an empty or overlong issue title.
	ErrInvalidIssueTitle = errs.New(207004, "invalid_issue_title", "invalid issue title")
	// ErrInvalidIssueStatus reports an unknown or archived issue status key.
	ErrInvalidIssueStatus = errs.New(207005, "invalid_issue_status", "invalid issue status")
	// ErrInvalidIssuePriority reports an unrecognized issue priority.
	ErrInvalidIssuePriority = errs.New(207006, "invalid_issue_priority", "invalid issue priority")
	// ErrIssueParentCycle reports a cyclic or invalid parent_issue_id assignment.
	ErrIssueParentCycle = errs.New(207007, "issue_parent_cycle", "parent issue would create a cycle")
	// ErrIssueAssigneeUnavailable reports an invalid assignee or missing/archived agent.
	ErrIssueAssigneeUnavailable = errs.New(207008, "issue_assignee_unavailable", "issue assignee is unavailable")
	// ErrIssueCommentNotFound reports a missing issue comment identifier.
	ErrIssueCommentNotFound = errs.New(207009, "issue_comment_not_found", "issue comment not found")
	// ErrInvalidIssueComment reports empty/overlong comment content or invalid parent_id.
	ErrInvalidIssueComment = errs.New(207010, "invalid_issue_comment", "invalid issue comment")
	// ErrIssueLabelNotFound reports a missing issue label identifier.
	ErrIssueLabelNotFound = errs.New(207011, "issue_label_not_found", "issue label not found")
	// ErrIssueLabelNameUsed reports a duplicate label name in the same scope.
	ErrIssueLabelNameUsed = errs.New(207012, "issue_label_name_used", "issue label name already exists")
	// ErrIssueTaskNotFound reports a missing issue task identifier.
	ErrIssueTaskNotFound = errs.New(207013, "issue_task_not_found", "issue task not found")
	// ErrIssueTaskNotAssigned reports attempting to run an issue without an active agent assignee.
	ErrIssueTaskNotAssigned = errs.New(207014, "issue_task_not_assigned", "issue has no active agent assignee")
	// ErrIssueTaskBusy reports attempting to run/rerun when an active task already exists.
	ErrIssueTaskBusy = errs.New(207015, "issue_task_busy", "issue already has an active task")
	// ErrInvalidIssueToolToken reports an invalid or inactive Issue MCP tool credential.
	ErrInvalidIssueToolToken = errs.New(207016, "invalid_issue_tool_token", "invalid or inactive issue tool token")
	// ErrInvalidIssueFile reports a missing file_id, invalid local path, or invalid cwd.
	ErrInvalidIssueFile = errs.New(207017, "invalid_issue_file", "invalid issue file or path")
	// ErrSubIssueLimitExceeded reports exceeding the MCP sub-issue creation limit or depth limit.
	ErrSubIssueLimitExceeded = errs.New(207018, "issue_sub_issue_limit", "sub-issue limit or nesting depth exceeded")
	// ErrTaskActive reports attempting to remove a worktree while a task is preparing or running.
	ErrTaskActive = errs.New(207019, "issue_task_active", "issue has an active task")
	// ErrInvalidBatchSize reports an empty or oversized batch update request.
	ErrInvalidBatchSize = errs.New(207020, "issue_invalid_batch_size", "batch size must be between 1 and 100")
	// ErrInteractionNotPending reports that the interaction is absent or already resolved.
	ErrInteractionNotPending = errs.New(207021, "issue_interaction_not_pending", "issue interaction is not pending")
	// ErrInvalidAnswer reports a malformed or mismatched interaction answer.
	ErrInvalidAnswer = errs.New(207022, "issue_invalid_answer", "invalid issue interaction answer")
)

// FileRef describes an uploaded/imported file attached to an issue or comment.
type FileRef = agentrun.FileRef

// PathRef describes a local filesystem path referenced by an issue or comment.
type PathRef = agentrun.PathRef

// IssueStatus defines one column in the issue status catalog.
type IssueStatus struct {
	Key         string         `json:"key"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Category    StatusCategory `json:"category"`
	Color       string         `json:"color"`
	Icon        string         `json:"icon"`
	IsSystem    bool           `json:"is_system"`
	Position    float64        `json:"position"`
	ArchivedAt  *time.Time     `json:"archived_at,omitempty"`
}

// IssueLabel defines a global or project-scoped tag.
type IssueLabel struct {
	ID          string    `json:"label_id"`
	ProjectID   string    `json:"project_id,omitempty"`
	Name        string    `json:"name"`
	Color       string    `json:"color"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// Issue is the core task-board item.
type Issue struct {
	ID                  string       `json:"issue_id"`
	Number              int64        `json:"number"`
	ProjectID           string       `json:"project_id,omitempty"`
	ParentIssueID       string       `json:"parent_issue_id,omitempty"`
	Title               string       `json:"title"`
	Description         string       `json:"description"`
	Files               []FileRef    `json:"files,omitempty"`
	Paths               []PathRef    `json:"paths,omitempty"`
	Status              string       `json:"status"`
	Priority            Priority     `json:"priority"`
	Position            float64      `json:"position"`
	Cwd                 string       `json:"cwd,omitempty"`
	AssigneeKind        AssigneeKind `json:"assignee_kind,omitempty"`
	AssigneeID          string       `json:"assignee_id,omitempty"`
	CreatorKind         ActorKind    `json:"creator_kind"`
	CreatorID           string       `json:"creator_id,omitempty"`
	ActiveTaskID        string       `json:"active_task_id,omitempty"`
	PendingInteractions int          `json:"pending_interactions"`
	WorktreePath        string       `json:"worktree_path,omitempty"`
	BranchName          string       `json:"branch_name,omitempty"`
	StartAt             *time.Time   `json:"start_at,omitempty"`
	DueAt               *time.Time   `json:"due_at,omitempty"`
	ArchivedAt          *time.Time   `json:"archived_at,omitempty"`
	PinnedAt            *time.Time   `json:"pinned_at,omitempty"`
	Revision            int64        `json:"revision"`
	StatusRevision      int64        `json:"status_revision"`
	ListSeq             int64        `json:"list_seq"`
	LastActivityAt      time.Time    `json:"last_activity_at"`
	CreatedAt           time.Time    `json:"created_at"`
	UpdatedAt           time.Time    `json:"updated_at"`
	Labels              []IssueLabel `json:"labels,omitempty"`
}

// IssueList is a snapshot or incremental delta of issues.
type IssueList struct {
	ListSeq int64   `json:"list_seq"`
	Issues  []Issue `json:"issues"`
}

// IssueFilter selects issues when after_list_seq is zero.
type IssueFilter struct {
	ProjectID       *string
	ParentIssueID   *string
	Status          *string
	Priority        *Priority
	AssigneeID      *string
	LabelIDs        []string
	IncludeArchived bool
	AfterListSeq    int64
}

// ProjectIssueStats aggregates non-archived issue counts per project.
type ProjectIssueStats struct {
	ProjectID   string `json:"project_id"`
	Total       int    `json:"total"`
	Unstarted   int    `json:"unstarted"`
	Started     int    `json:"started"`
	Done        int    `json:"done"`
	Closed      int    `json:"closed"`
	ActiveTasks int    `json:"active_tasks"`
}

// CreateIssueInput holds fields for creating an issue.
type CreateIssueInput struct {
	ProjectID     *string
	ParentIssueID *string
	Title         string
	Description   string
	FileIDs       []string
	Paths         []PathRef
	Status        *string
	Priority      *Priority
	Position      *float64
	Cwd           string
	AssigneeKind  *AssigneeKind
	AssigneeID    *string
	CreatorKind   ActorKind
	CreatorID     string
	LabelIDs      []string
	StartAt       *time.Time
	DueAt         *time.Time
}

// UpdateIssuePatch holds optional updates for an issue.
type UpdateIssuePatch struct {
	ExpectedRevision *int64
	ProjectID        *string
	ClearProject     bool
	ParentIssueID    *string
	ClearParent      bool
	Title            *string
	Description      *string
	FileIDs          *[]string
	Paths            *[]PathRef
	Status           *string
	Priority         *Priority
	Position         *float64
	Cwd              *string
	AssigneeKind     *AssigneeKind
	AssigneeID       *string
	ClearAssignee    bool
	LabelIDs         *[]string
	StartAt          *time.Time
	ClearStartAt     bool
	DueAt            *time.Time
	ClearDueAt       bool
	Pinned           *bool
	ActorKind        ActorKind
	ActorID          string
	CallerTaskID     string
}

// BatchUpdatePatch applies homogeneous updates to up to 100 issues atomically.
type BatchUpdatePatch struct {
	IssueIDs      []string
	Status        *string
	Priority      *Priority
	ProjectID     *string
	ClearProject  bool
	AssigneeKind  *AssigneeKind
	AssigneeID    *string
	ClearAssignee bool
}

// CreateLabelInput creates a global or project-scoped label.
type CreateLabelInput struct {
	ProjectID   *string
	Name        string
	Color       string
	Description string
}

// UpdateLabelPatch updates a label's mutable fields.
type UpdateLabelPatch struct {
	Name        *string
	Color       *string
	Description *string
}

// IssueService defines board operations exposed by modules/issue.
type IssueService interface {
	ListStatuses(ctx context.Context, includeArchived bool) ([]IssueStatus, error)
	ListIssues(ctx context.Context, filter *IssueFilter) (IssueList, error)
	GetIssue(ctx context.Context, issueID string) (Issue, error)
	CreateIssue(ctx context.Context, input *CreateIssueInput) (Issue, error)
	UpdateIssue(ctx context.Context, issueID string, patch *UpdateIssuePatch) (Issue, error)
	MoveIssue(ctx context.Context, issueID, status string, position float64, expectedRevision *int64) (Issue, error)
	BatchUpdateIssues(ctx context.Context, patch *BatchUpdatePatch) ([]Issue, error)
	ArchiveIssue(ctx context.Context, issueID string) (Issue, error)
	RestoreIssue(ctx context.Context, issueID string) (Issue, error)
	DeleteIssue(ctx context.Context, issueID string) error
	GetProjectIssueStats(ctx context.Context, projectIDs []string) ([]ProjectIssueStats, error)
	ListLabels(ctx context.Context, projectID *string) ([]IssueLabel, error)
	CreateLabel(ctx context.Context, input CreateLabelInput) (IssueLabel, error)
	UpdateLabel(ctx context.Context, labelID string, patch UpdateLabelPatch) (IssueLabel, error)
	DeleteLabel(ctx context.Context, labelID string) error
	SetIssueLabels(ctx context.Context, issueID string, labelIDs []string) (Issue, error)
}
