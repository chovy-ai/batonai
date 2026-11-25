package contract

import (
	"context"
	"time"
)

// IssueComment is a comment or reply on an issue.
type IssueComment struct {
	ID           string     `json:"comment_id"`
	IssueID      string     `json:"issue_id"`
	ParentID     string     `json:"parent_id,omitempty"`
	AuthorKind   ActorKind  `json:"author_kind"`
	AuthorID     string     `json:"author_id,omitempty"`
	SourceTaskID string     `json:"source_task_id,omitempty"`
	Content      string     `json:"content"`
	Files        []FileRef  `json:"files,omitempty"`
	Paths        []PathRef  `json:"paths,omitempty"`
	ResolvedAt   *time.Time `json:"resolved_at,omitempty"`
	DeletedAt    *time.Time `json:"deleted_at,omitempty"`
	Revision     int64      `json:"revision"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

// IssueActivity is an immutable audit record on an issue.
type IssueActivity struct {
	ID        string    `json:"activity_id"`
	IssueID   string    `json:"issue_id"`
	ActorKind ActorKind `json:"actor_kind"`
	ActorID   string    `json:"actor_id,omitempty"`
	Action    string    `json:"action"`
	Details   string    `json:"details"`
	CreatedAt time.Time `json:"created_at"`
}

// CreateCommentInput creates a new comment on an issue.
type CreateCommentInput struct {
	IssueID      string
	ParentID     *string
	AuthorKind   ActorKind
	AuthorID     string
	SourceTaskID string
	Content      string
	FileIDs      []string
	Paths        []PathRef
}

// UpdateCommentPatch updates an existing comment.
type UpdateCommentPatch struct {
	Content string
	FileIDs *[]string
	Paths   *[]PathRef
}

// CommentService defines comment and activity operations for issues.
type CommentService interface {
	ListComments(ctx context.Context, issueID string) ([]IssueComment, error)
	CreateComment(ctx context.Context, input *CreateCommentInput) (IssueComment, error)
	UpdateComment(ctx context.Context, commentID string, patch UpdateCommentPatch) (IssueComment, error)
	DeleteComment(ctx context.Context, commentID string) error
	ResolveComment(ctx context.Context, commentID string, resolved bool) (IssueComment, error)
	ListActivities(ctx context.Context, issueID string) ([]IssueActivity, error)
}
