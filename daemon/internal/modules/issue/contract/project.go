package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// ProjectStatus identifies a project lifecycle status.
type ProjectStatus string

// Project lifecycle status values.
const (
	ProjectStatusBacklog   ProjectStatus = "backlog"
	ProjectStatusPlanned   ProjectStatus = "planned"
	ProjectStatusActive    ProjectStatus = "active"
	ProjectStatusPaused    ProjectStatus = "paused"
	ProjectStatusCompleted ProjectStatus = "completed"
	ProjectStatusCancelled ProjectStatus = "cancelled"
)

// ProjectLeadKind identifies who leads a project.
type ProjectLeadKind string

// Project lead actor kinds.
const (
	ProjectLeadKindUser  ProjectLeadKind = "user"
	ProjectLeadKindAgent ProjectLeadKind = "agent"
)

// ProjectResourceKind identifies a resource attached to a project.
type ProjectResourceKind string

// Project resource kinds.
const (
	ProjectResourceKindLocalDirectory ProjectResourceKind = "local_directory"
)

// ProjectExecutionMode determines how agent tasks execute inside a project resource.
type ProjectExecutionMode string

// Project resource execution modes.
const (
	ProjectExecutionModeWorktree ProjectExecutionMode = "worktree"
	ProjectExecutionModeInPlace  ProjectExecutionMode = "in_place"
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

// Project is a task-board grouping container that owns local directory resources and scopes issues.
type Project struct {
	ID          string            `json:"project_id"`
	Title       string            `json:"title"`
	Description string            `json:"description"`
	Icon        string            `json:"icon"`
	Status      ProjectStatus     `json:"status"`
	Priority    Priority          `json:"priority"`
	LeadKind    ProjectLeadKind   `json:"lead_kind,omitempty"`
	LeadID      string            `json:"lead_id,omitempty"`
	StartAt     *time.Time        `json:"start_at,omitempty"`
	DueAt       *time.Time        `json:"due_at,omitempty"`
	ArchivedAt  *time.Time        `json:"archived_at,omitempty"`
	ListSeq     int64             `json:"list_seq"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
	Resources   []ProjectResource `json:"resources,omitempty"`
}

// ProjectResource binds a local directory or repository to a project.
type ProjectResource struct {
	ID            string               `json:"resource_id"`
	ProjectID     string               `json:"project_id"`
	Kind          ProjectResourceKind  `json:"kind"`
	Path          string               `json:"path"`
	Label         string               `json:"label"`
	ExecutionMode ProjectExecutionMode `json:"execution_mode"`
	Position      int                  `json:"position"`
	CreatedAt     time.Time            `json:"created_at"`
	UpdatedAt     time.Time            `json:"updated_at"`
}

// ProjectList is a snapshot or incremental delta of projects.
type ProjectList struct {
	ListSeq  int64     `json:"list_seq"`
	Projects []Project `json:"projects"`
}

// CreateProjectInput holds fields for creating a project.
type CreateProjectInput struct {
	Title       string
	Description string
	Icon        string
	Status      *ProjectStatus
	Priority    *Priority
	LeadKind    *ProjectLeadKind
	LeadID      *string
	StartAt     *time.Time
	DueAt       *time.Time
}

// UpdateProjectPatch holds optional fields for updating a project.
type UpdateProjectPatch struct {
	Title        *string
	Description  *string
	Icon         *string
	Status       *ProjectStatus
	Priority     *Priority
	LeadKind     *ProjectLeadKind
	LeadID       *string
	ClearLead    bool
	StartAt      *time.Time
	ClearStartAt bool
	DueAt        *time.Time
	ClearDueAt   bool
}

// ProjectResourceInput holds fields for binding a resource to a project.
type ProjectResourceInput struct {
	Kind          ProjectResourceKind
	Path          string
	Label         string
	ExecutionMode *ProjectExecutionMode
}

// ProjectResourcePatch holds optional fields for updating a project resource.
type ProjectResourcePatch struct {
	Label         *string
	ExecutionMode *ProjectExecutionMode
	Position      *int
}

// DirectoryProbe reports whether a local directory supports Git worktree isolation.
type DirectoryProbe struct {
	Path                     string               `json:"path"`
	IsGitRepo                bool                 `json:"is_git_repo"`
	GitRoot                  string               `json:"git_root,omitempty"`
	HasHead                  bool                 `json:"has_head"`
	SupportsWorktree         bool                 `json:"supports_worktree"`
	RecommendedExecutionMode ProjectExecutionMode `json:"recommended_execution_mode"`
}

// ProjectDeleteHook is invoked inside DeleteProject's SQLite write transaction before deleting the project row.
type ProjectDeleteHook func(ctx context.Context, projectID string) error

// ProjectService is the contract for task-board projects and local directory resources.
type ProjectService interface {
	ListProjects(ctx context.Context, includeArchived bool, afterListSeq int64) (ProjectList, error)
	GetProject(ctx context.Context, projectID string) (Project, error)
	CreateProject(ctx context.Context, input *CreateProjectInput) (Project, error)
	UpdateProject(ctx context.Context, projectID string, patch *UpdateProjectPatch) (Project, error)
	ArchiveProject(ctx context.Context, projectID string) (Project, error)
	RestoreProject(ctx context.Context, projectID string) (Project, error)
	DeleteProject(ctx context.Context, projectID string) error
	AddResource(ctx context.Context, projectID string, input ProjectResourceInput) (ProjectResource, error)
	UpdateResource(ctx context.Context, projectID, resourceID string, patch ProjectResourcePatch) (ProjectResource, error)
	DeleteResource(ctx context.Context, projectID, resourceID string) error
	ProbeDirectory(ctx context.Context, path string) (DirectoryProbe, error)
	OnProjectDelete(hook ProjectDeleteHook)
}
