// Package contract defines the public types, error codes, and service interfaces for modules/project.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Status identifies a project lifecycle status.
type Status string

// Project lifecycle status values.
const (
	StatusBacklog   Status = "backlog"
	StatusPlanned   Status = "planned"
	StatusActive    Status = "active"
	StatusPaused    Status = "paused"
	StatusCompleted Status = "completed"
	StatusCancelled Status = "cancelled"
)

// Priority identifies a project priority level.
type Priority string

// Project priority values.
const (
	PriorityUrgent Priority = "urgent"
	PriorityHigh   Priority = "high"
	PriorityMedium Priority = "medium"
	PriorityLow    Priority = "low"
	PriorityNone   Priority = "none"
)

// LeadKind identifies who leads a project.
type LeadKind string

// Project lead actor kinds.
const (
	LeadKindUser  LeadKind = "user"
	LeadKindAgent LeadKind = "agent"
)

// ResourceKind identifies a resource attached to a project.
type ResourceKind string

// Project resource kinds.
const (
	ResourceKindLocalDirectory ResourceKind = "local_directory"
)

// ExecutionMode determines how agent tasks execute inside a project resource.
type ExecutionMode string

// Project resource execution modes.
const (
	ExecutionModeWorktree ExecutionMode = "worktree"
	ExecutionModeInPlace  ExecutionMode = "in_place"
)

// Stream topic and push event types for project updates.
const (
	TopicProjects      = "projects"
	PushProjectSummary = "project.summaries"
	PushProjectDeleted = "project.deleted"
)

var (
	// ErrProjectNotFound reports a missing project identifier.
	ErrProjectNotFound = errs.New(208001, "project_not_found", "project not found")
	// ErrProjectArchived reports a mutation attempted on an archived project.
	ErrProjectArchived = errs.New(208002, "project_archived", "project is archived")
	// ErrInvalidProjectTitle reports an empty or overlong project title.
	ErrInvalidProjectTitle = errs.New(208003, "invalid_project_title", "invalid project title")
	// ErrInvalidProjectStatus reports an unrecognized project status.
	ErrInvalidProjectStatus = errs.New(208004, "invalid_project_status", "invalid project status")
	// ErrProjectResourceNotFound reports a missing project resource identifier.
	ErrProjectResourceNotFound = errs.New(208005, "project_resource_not_found", "project resource not found")
	// ErrProjectResourcePathUsed reports a duplicate path bound to the same project.
	ErrProjectResourcePathUsed = errs.New(208006, "project_resource_path_used", "project resource path is already bound")
	// ErrInvalidProjectResourcePath reports a missing, relative, non-directory, or daemon-private path.
	ErrInvalidProjectResourcePath = errs.New(208007, "invalid_project_resource_path", "invalid project resource path")
	// ErrInvalidProjectExecutionMode reports an unsupported execution mode or resource kind.
	ErrInvalidProjectExecutionMode = errs.New(208008, "invalid_project_execution_mode", "invalid project resource kind or execution mode")
	// ErrWorktreeRequiresGit reports selecting worktree mode on a non-Git or empty-HEAD directory.
	ErrWorktreeRequiresGit = errs.New(208009, "project_worktree_requires_git", "worktree execution mode requires a git repository with a HEAD commit")
	// ErrInvalidProjectPriority reports an unrecognized project priority.
	ErrInvalidProjectPriority = errs.New(208010, "invalid_project_priority", "invalid project priority")
	// ErrProjectLeadUnavailable reports an invalid lead kind or missing/archived lead agent.
	ErrProjectLeadUnavailable = errs.New(208011, "project_lead_unavailable", "project lead is unavailable")
)

// Project is an independent isolation container that owns local directory resources and groups issues.
type Project struct {
	ID          string     `json:"project_id"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Icon        string     `json:"icon"`
	Status      Status     `json:"status"`
	Priority    Priority   `json:"priority"`
	LeadKind    LeadKind   `json:"lead_kind,omitempty"`
	LeadID      string     `json:"lead_id,omitempty"`
	StartAt     *time.Time `json:"start_at,omitempty"`
	DueAt       *time.Time `json:"due_at,omitempty"`
	ArchivedAt  *time.Time `json:"archived_at,omitempty"`
	ListSeq     int64      `json:"list_seq"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
	Resources   []Resource `json:"resources,omitempty"`
}

// Resource binds a local directory or repository to a project.
type Resource struct {
	ID            string        `json:"resource_id"`
	ProjectID     string        `json:"project_id"`
	Kind          ResourceKind  `json:"kind"`
	Path          string        `json:"path"`
	Label         string        `json:"label"`
	ExecutionMode ExecutionMode `json:"execution_mode"`
	Position      int           `json:"position"`
	CreatedAt     time.Time     `json:"created_at"`
	UpdatedAt     time.Time     `json:"updated_at"`
}

// ProjectList is a snapshot or incremental delta of projects.
type ProjectList struct {
	ListSeq  int64     `json:"list_seq"`
	Projects []Project `json:"projects"`
}

// CreateInput holds fields for creating a project.
type CreateInput struct {
	Title       string
	Description string
	Icon        string
	Status      *Status
	Priority    *Priority
	LeadKind    *LeadKind
	LeadID      *string
	StartAt     *time.Time
	DueAt       *time.Time
}

// UpdatePatch holds optional fields for updating a project.
type UpdatePatch struct {
	Title        *string
	Description  *string
	Icon         *string
	Status       *Status
	Priority     *Priority
	LeadKind     *LeadKind
	LeadID       *string
	ClearLead    bool
	StartAt      *time.Time
	ClearStartAt bool
	DueAt        *time.Time
	ClearDueAt   bool
}

// ResourceInput holds fields for binding a resource to a project.
type ResourceInput struct {
	Kind          ResourceKind
	Path          string
	Label         string
	ExecutionMode *ExecutionMode
}

// ResourcePatch holds optional fields for updating a project resource.
type ResourcePatch struct {
	Label         *string
	ExecutionMode *ExecutionMode
	Position      *int
}

// DirectoryProbe reports whether a local directory supports Git worktree isolation.
type DirectoryProbe struct {
	Path                     string        `json:"path"`
	IsGitRepo                bool          `json:"is_git_repo"`
	GitRoot                  string        `json:"git_root,omitempty"`
	HasHead                  bool          `json:"has_head"`
	SupportsWorktree         bool          `json:"supports_worktree"`
	RecommendedExecutionMode ExecutionMode `json:"recommended_execution_mode"`
}

// ProjectDeleteHook is invoked inside DeleteProject's SQLite write transaction before deleting the project row.
type ProjectDeleteHook func(ctx context.Context, projectID string) error

// Service is the cross-module contract exposed by modules/project.
type Service interface {
	ListProjects(ctx context.Context, includeArchived bool, afterListSeq int64) (ProjectList, error)
	GetProject(ctx context.Context, projectID string) (Project, error)
	CreateProject(ctx context.Context, input *CreateInput) (Project, error)
	UpdateProject(ctx context.Context, projectID string, patch *UpdatePatch) (Project, error)
	ArchiveProject(ctx context.Context, projectID string) (Project, error)
	RestoreProject(ctx context.Context, projectID string) (Project, error)
	DeleteProject(ctx context.Context, projectID string) error
	AddResource(ctx context.Context, projectID string, input ResourceInput) (Resource, error)
	UpdateResource(ctx context.Context, projectID, resourceID string, patch ResourcePatch) (Resource, error)
	DeleteResource(ctx context.Context, projectID, resourceID string) error
	ProbeDirectory(ctx context.Context, path string) (DirectoryProbe, error)
	OnProjectDelete(hook ProjectDeleteHook)
}
