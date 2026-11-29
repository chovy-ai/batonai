package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// TaskStatus is the lifecycle state of an issue_task execution attempt.
type TaskStatus string

// Issue task lifecycle statuses.
const (
	TaskStatusQueued    TaskStatus = "queued"
	TaskStatusPreparing TaskStatus = "preparing"
	TaskStatusRunning   TaskStatus = "running"
	TaskStatusCompleted TaskStatus = "completed"
	TaskStatusFailed    TaskStatus = "failed"
	TaskStatusCancelled TaskStatus = "cancelled"
)

// TriggerKind classifies what caused an issue_task to be created.
type TriggerKind string

// Issue task trigger kinds.
const (
	TriggerKindAssign  TriggerKind = "assign"
	TriggerKindStatus  TriggerKind = "status"
	TriggerKindComment TriggerKind = "comment"
	TriggerKindManual  TriggerKind = "manual"
	TriggerKindRerun   TriggerKind = "rerun"
)

// Type aliases re-exporting agentrun transcript/event types without leaking agentrun into biz.
type (
	// SessionEvent aliases agentrun.SessionEvent.
	SessionEvent = agentrun.SessionEvent
	// TurnContent aliases agentrun.TurnContent.
	TurnContent = agentrun.TurnContent
	// TurnMessage aliases agentrun.Message.
	TurnMessage = agentrun.Message
	// EventPage aliases agentrun.EventPage.
	EventPage = agentrun.EventPage
	// FileEdit aliases agentrun.FileEdit.
	FileEdit = agentrun.FileEdit
	// TurnStatus aliases agentrun.TurnStatus.
	TurnStatus = agentrun.TurnStatus
)

// TurnPage is one consistent runtime history snapshot with its session event cursor.
type TurnPage struct {
	Turns         []TurnContent
	HasOlderTurns bool
	LastSeq       int64
}

// Re-exported agentrun event constants.
const (
	EventTurnCompleted        = string(agentrun.EventTurnCompleted)
	EventInteractionRequested = string(agentrun.EventInteractionRequested)
	EventInteractionResolved  = string(agentrun.EventInteractionResolved)
	EventMessageCreated       = agentrun.EventMessageCreated
	TurnStatusRunning         = agentrun.TurnRunning
	TurnStatusCompleted       = agentrun.TurnCompleted
	TurnStatusFailed          = agentrun.TurnFailed
	TurnStatusInterrupted     = agentrun.TurnInterrupted
)

// IssueTask records one queued, running, or settled agent execution for an issue.
type IssueTask struct {
	ID                  string      `json:"task_id"`
	IssueID             string      `json:"issue_id"`
	AgentID             string      `json:"agent_id"`
	SessionID           string      `json:"session_id,omitempty"`
	TurnID              string      `json:"turn_id,omitempty"`
	StartSeq            int64       `json:"start_seq"`
	Status              TaskStatus  `json:"status"`
	TriggerKind         TriggerKind `json:"trigger_kind"`
	TriggerCommentID    string      `json:"trigger_comment_id,omitempty"`
	CoalescedCommentIDs []string    `json:"coalesced_comment_ids,omitempty"`
	ForceFreshSession   bool        `json:"force_fresh_session"`
	StatusOwnedRevision int64       `json:"-"`
	Cwd                 string      `json:"cwd,omitempty"`
	WorktreePath        string      `json:"worktree_path,omitempty"`
	BranchName          string      `json:"branch_name,omitempty"`
	PromptSnapshot      string      `json:"-"`
	ResultSummary       string      `json:"result_summary,omitempty"`
	ErrorCode           *int32      `json:"error_code,omitempty"`
	ErrorMsg            string      `json:"error_msg,omitempty"`
	QueuedAt            time.Time   `json:"queued_at"`
	StartedAt           *time.Time  `json:"started_at,omitempty"`
	EndedAt             *time.Time  `json:"ended_at,omitempty"`
}

// WorktreeStatus reports the live on-disk status of an issue's Git worktree.
type WorktreeStatus struct {
	Exists       bool   `json:"exists"`
	WorktreePath string `json:"worktree_path,omitempty"`
	BranchName   string `json:"branch_name,omitempty"`
	DirtyFiles   int    `json:"dirty_files"`
}

// ToolAuth authenticates an Issue MCP tool call against an active running issue task.
type ToolAuth struct {
	IssueID   string
	SessionID string
	Token     string
}

// ToolFileEntry describes an accessible issue or comment file exposed to the Issue MCP.
type ToolFileEntry struct {
	Source    string `json:"source"`
	SourceID  string `json:"source_id"`
	FileID    string `json:"file_id"`
	Name      string `json:"name"`
	MimeType  string `json:"mime_type"`
	Size      int64  `json:"size"`
	LocalPath string `json:"local_path"`
}

// ToolIssueView bundles the issue and recent comments returned by ToolGetIssue.
type ToolIssueView struct {
	Issue          Issue          `json:"issue"`
	RecentComments []IssueComment `json:"recent_comments"`
}

// ToolIssueFiles bundles all non-deleted issue/comment files and path references.
type ToolIssueFiles struct {
	Files []ToolFileEntry `json:"files"`
	Paths []PathRef       `json:"paths"`
}

// ToolCreateSubIssueInput creates a child issue via the Issue MCP.
type ToolCreateSubIssueInput struct {
	Title       string
	Description string
	Status      *string
	Priority    *Priority
}

// TaskService defines execution, transcript reading, interaction answering, and worktree inspection.
type TaskService interface {
	ListIssueTasks(ctx context.Context, issueID string) ([]IssueTask, error)
	GetIssueTask(ctx context.Context, taskID string) (IssueTask, error)
	RunIssue(ctx context.Context, issueID string) (IssueTask, error)
	RerunIssue(ctx context.Context, issueID string, freshSession bool) (IssueTask, error)
	CancelIssueTask(ctx context.Context, taskID string) (IssueTask, error)
	ListTaskTurns(ctx context.Context, taskID string, beforeIndex int64, limit int32) (TurnPage, error)
	ListTaskEvents(ctx context.Context, taskID string, afterSeq int64, limit int32) (EventPage, error)
	ReadTaskTurn(ctx context.Context, taskID, turnID string) (TurnContent, error)
	ReadTaskChange(ctx context.Context, taskID string, seq int64, index int32) (FileEdit, error)
	AnswerIssueInteraction(ctx context.Context, issueID, interactionID, status, answer string) error
	InspectIssueWorktree(ctx context.Context, issueID string) (WorktreeStatus, error)
	RemoveIssueWorktree(ctx context.Context, issueID string) error
}

// ToolService defines the Issue MCP RPC operations authenticated by (issue_id, session_id, token).
type ToolService interface {
	ToolGetIssue(ctx context.Context, auth ToolAuth) (ToolIssueView, error)
	ToolListIssueFiles(ctx context.Context, auth ToolAuth) (ToolIssueFiles, error)
	ToolUpdateIssueStatus(ctx context.Context, auth ToolAuth, status string) (Issue, error)
	ToolAddComment(ctx context.Context, auth ToolAuth, content string, parentID *string) (IssueComment, error)
	ToolListSubIssues(ctx context.Context, auth ToolAuth) ([]Issue, error)
	ToolCreateSubIssue(ctx context.Context, auth ToolAuth, input ToolCreateSubIssueInput) (Issue, error)
}
