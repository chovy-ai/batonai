// Package comment implements threaded issue comments, attachments, soft-delete placeholders, and activity logs.
package comment

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const (
	maxCommentContentLen = 100000
	maxPathsPerComment   = 64
)

// Tx controls SQLite transaction boundaries and post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// Repository persists comments, comment attachments, and issue activities.
type Repository interface {
	GetIssue(ctx context.Context, issueID string) (contract.Issue, error)
	NextIssueListSeq(ctx context.Context) (int64, error)
	TouchIssueActivity(ctx context.Context, issueID string, listSeq int64, at time.Time) (contract.Issue, error)
	ListCommentsByIssue(ctx context.Context, issueID string) ([]contract.IssueComment, error)
	ListRecentCommentsByIssue(ctx context.Context, issueID string, limit int) ([]contract.IssueComment, error)
	GetComment(ctx context.Context, commentID string) (contract.IssueComment, error)
	CountReplies(ctx context.Context, parentCommentID string) (int, error)
	CreateComment(ctx context.Context, item *contract.IssueComment) (contract.IssueComment, error)
	UpdateComment(ctx context.Context, commentID, content string, paths []contract.PathRef, updatedAt time.Time) (contract.IssueComment, error)
	SetCommentResolved(ctx context.Context, commentID string, resolvedAt *time.Time, updatedAt time.Time) (contract.IssueComment, error)
	SoftDeleteComment(ctx context.Context, commentID string, deletedAt time.Time) (contract.IssueComment, error)
	HardDeleteComment(ctx context.Context, commentID string) (bool, error)
	ListCommentFiles(ctx context.Context, commentID string) ([]contract.FileRef, error)
	ListCommentFilesByIssue(ctx context.Context, issueID string) (map[string][]contract.FileRef, error)
	ReplaceCommentFiles(ctx context.Context, commentID string, files []contract.FileRef, createdAt time.Time) error
	DeleteCommentFiles(ctx context.Context, commentID string) error
	CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error)
	ListActivitiesByIssue(ctx context.Context, issueID string) ([]contract.IssueActivity, error)
}

// PathValidator validates local PathRef entries.
type PathValidator interface {
	ValidatePaths(paths []contract.PathRef) ([]contract.PathRef, error)
}

// FileStorage resolves file metadata and manages transactional retain/release for issue_comment owners.
type FileStorage interface {
	ResolveFiles(ctx context.Context, fileIDs []string) ([]contract.FileRef, error)
	ReplaceOwnerFiles(ctx context.Context, ownerKind, ownerID string, fileIDs []string) error
	ReleaseOwner(ctx context.Context, ownerKind, ownerID string) error
}

// EventPublisher emits comment and activity notifications.
type EventPublisher interface {
	PublishCommentCreated(ctx context.Context, item *contract.IssueComment)
	PublishCommentUpdated(ctx context.Context, item *contract.IssueComment)
	PublishCommentDeleted(ctx context.Context, issueID, commentID string)
	PublishActivityCreated(ctx context.Context, item *contract.IssueActivity)
}

// ExecutionTrigger notifies the execution engine when a user posts a comment on an agent-assigned issue.
type ExecutionTrigger interface {
	OnCommentCreatedInTx(ctx context.Context, issue *contract.Issue, comment *contract.IssueComment) error
}

// Manager implements contract.CommentService.
type Manager struct {
	repo      Repository
	paths     PathValidator
	files     FileStorage
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator

	hookMu  sync.RWMutex
	trigger ExecutionTrigger
}

var _ contract.CommentService = (*Manager)(nil)

// New constructs a comment Manager.
func New(
	repo Repository,
	paths PathValidator,
	files FileStorage,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
) *Manager {
	return &Manager{
		repo:      repo,
		paths:     paths,
		files:     files,
		publisher: publisher,
		tx:        tx,
		clock:     clk,
		ids:       ids,
	}
}

// SetExecutionTrigger connects comment creation to agent wake/steer execution.
func (m *Manager) SetExecutionTrigger(t ExecutionTrigger) {
	m.hookMu.Lock()
	m.trigger = t
	m.hookMu.Unlock()
}

// ListComments returns all comments (including soft-deleted placeholders) for an issue.
func (m *Manager) ListComments(ctx context.Context, issueID string) ([]contract.IssueComment, error) {
	var out []contract.IssueComment
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := m.repo.GetIssue(ctx, issueID); err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		items, err := m.repo.ListCommentsByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("list comments for issue %s: %w", issueID, err)
		}
		filesByComment, err := m.repo.ListCommentFilesByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("list comment files for issue %s: %w", issueID, err)
		}
		for i := range items {
			items[i].Files = filesByComment[items[i].ID]
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list comments transaction: %w", err)
	}
	return out, nil
}

// ListRecentComments returns up to limit non-deleted recent comments for MCP context.
func (m *Manager) ListRecentComments(ctx context.Context, issueID string, limit int) ([]contract.IssueComment, error) {
	var out []contract.IssueComment
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		items, err := m.repo.ListRecentCommentsByIssue(ctx, issueID, limit)
		if err != nil {
			return fmt.Errorf("list recent comments for issue %s: %w", issueID, err)
		}
		filesByComment, err := m.repo.ListCommentFilesByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("list comment files for issue %s: %w", issueID, err)
		}
		for i := range items {
			items[i].Files = filesByComment[items[i].ID]
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list recent comments transaction: %w", err)
	}
	return out, nil
}

// CreateComment creates a comment (with optional files/paths) and triggers assigned agent wake/steer.
func (m *Manager) CreateComment(ctx context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error) {
	if input == nil {
		return contract.IssueComment{}, contract.ErrInvalidIssueComment
	}
	content := strings.TrimSpace(input.Content)
	if content == "" || utf8.RuneCountInString(content) > maxCommentContentLen {
		return contract.IssueComment{}, contract.ErrInvalidIssueComment
	}
	paths, err := m.validatePaths(input.Paths)
	if err != nil {
		return contract.IssueComment{}, err
	}
	files, err := m.resolveFiles(ctx, input.FileIDs)
	if err != nil {
		return contract.IssueComment{}, err
	}
	authorKind := input.AuthorKind
	if authorKind == "" {
		authorKind = contract.ActorKindUser
	}

	var created contract.IssueComment
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		item, err := m.createCommentInTx(ctx, input, content, authorKind, files, paths)
		if err != nil {
			return err
		}
		created = item
		return nil
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("create comment transaction: %w", err)
	}
	return created, nil
}

// CreateSystemOrAgentCommentInTx creates a comment inside an existing transaction (used by Observer fallback).
func (m *Manager) CreateSystemOrAgentCommentInTx(ctx context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error) {
	if input == nil {
		return contract.IssueComment{}, contract.ErrInvalidIssueComment
	}
	content := strings.TrimSpace(input.Content)
	if content == "" {
		return contract.IssueComment{}, contract.ErrInvalidIssueComment
	}
	return m.createCommentInTx(ctx, input, content, input.AuthorKind, nil, nil)
}

// UpdateComment updates a non-deleted comment's content and optional files/paths.
func (m *Manager) UpdateComment(ctx context.Context, commentID string, patch contract.UpdateCommentPatch) (contract.IssueComment, error) {
	content, resolvedFiles, validatedPaths, err := m.prepareCommentPatch(ctx, patch)
	if err != nil {
		return contract.IssueComment{}, err
	}

	var updated contract.IssueComment
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		item, err := m.applyCommentUpdateInTx(ctx, commentID, content, patch, resolvedFiles, validatedPaths)
		if err != nil {
			return err
		}
		updated = item
		return nil
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("update comment transaction: %w", err)
	}
	return updated, nil
}

// DeleteComment soft-deletes a comment with replies (immediately releasing its files) or hard-deletes a leaf comment.
func (m *Manager) DeleteComment(ctx context.Context, commentID string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetComment(ctx, commentID)
		if err != nil {
			return fmt.Errorf("load comment %s: %w", commentID, err)
		}
		replies, err := m.repo.CountReplies(ctx, commentID)
		if err != nil {
			return fmt.Errorf("count replies for comment %s: %w", commentID, err)
		}
		if err := m.releaseCommentFilesInTx(ctx, commentID); err != nil {
			return err
		}
		if replies > 0 {
			return m.softDeleteCommentInTx(ctx, commentID)
		}
		return m.hardDeleteCommentInTx(ctx, current.IssueID, commentID)
	})
	if err != nil {
		return fmt.Errorf("delete comment transaction: %w", err)
	}
	return nil
}

// ResolveComment marks a comment thread resolved or unresolved.
func (m *Manager) ResolveComment(ctx context.Context, commentID string, resolved bool) (contract.IssueComment, error) {
	var updated contract.IssueComment
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetComment(ctx, commentID)
		if err != nil {
			return fmt.Errorf("load comment %s: %w", commentID, err)
		}
		if current.DeletedAt != nil {
			return contract.ErrIssueCommentNotFound
		}
		now := m.clock.Now().UTC()
		var resolvedAt *time.Time
		if resolved {
			resolvedAt = &now
		}
		updated, err = m.repo.SetCommentResolved(ctx, commentID, resolvedAt, now)
		if err != nil {
			return fmt.Errorf("resolve comment %s: %w", commentID, err)
		}
		files, err := m.repo.ListCommentFiles(ctx, commentID)
		if err != nil {
			return fmt.Errorf("load files for comment %s: %w", commentID, err)
		}
		updated.Files = files
		published := updated
		m.tx.AfterCommit(ctx, func(postCtx context.Context) {
			m.publisher.PublishCommentUpdated(postCtx, &published)
		})
		return nil
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("resolve comment transaction: %w", err)
	}
	return updated, nil
}

// ListActivities returns the chronological audit log of an issue.
func (m *Manager) ListActivities(ctx context.Context, issueID string) ([]contract.IssueActivity, error) {
	var out []contract.IssueActivity
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := m.repo.GetIssue(ctx, issueID); err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		items, err := m.repo.ListActivitiesByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("list activities for issue %s: %w", issueID, err)
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list activities transaction: %w", err)
	}
	return out, nil
}

func (m *Manager) prepareCommentPatch(
	ctx context.Context,
	patch contract.UpdateCommentPatch,
) (string, []contract.FileRef, []contract.PathRef, error) {
	content := strings.TrimSpace(patch.Content)
	if content == "" || utf8.RuneCountInString(content) > maxCommentContentLen {
		return "", nil, nil, contract.ErrInvalidIssueComment
	}
	var resolvedFiles []contract.FileRef
	if patch.FileIDs != nil {
		var err error
		resolvedFiles, err = m.resolveFiles(ctx, *patch.FileIDs)
		if err != nil {
			return "", nil, nil, err
		}
	}
	var validatedPaths []contract.PathRef
	if patch.Paths != nil {
		var err error
		validatedPaths, err = m.validatePaths(*patch.Paths)
		if err != nil {
			return "", nil, nil, err
		}
	}
	return content, resolvedFiles, validatedPaths, nil
}

func (m *Manager) applyCommentUpdateInTx(
	ctx context.Context,
	commentID string,
	content string,
	patch contract.UpdateCommentPatch,
	resolvedFiles []contract.FileRef,
	validatedPaths []contract.PathRef,
) (contract.IssueComment, error) {
	current, err := m.repo.GetComment(ctx, commentID)
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("load comment %s: %w", commentID, err)
	}
	if current.DeletedAt != nil {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	paths := current.Paths
	if patch.Paths != nil {
		paths = validatedPaths
	}
	now := m.clock.Now().UTC()
	updated, err := m.repo.UpdateComment(ctx, commentID, content, paths, now)
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("update comment %s: %w", commentID, err)
	}
	if patch.FileIDs != nil {
		if err := m.syncCommentFilesInTx(ctx, commentID, resolvedFiles, now); err != nil {
			return contract.IssueComment{}, err
		}
		updated.Files = resolvedFiles
	} else {
		files, err := m.repo.ListCommentFiles(ctx, commentID)
		if err != nil {
			return contract.IssueComment{}, fmt.Errorf("load files for comment %s: %w", commentID, err)
		}
		updated.Files = files
	}
	published := updated
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishCommentUpdated(postCtx, &published)
	})
	return updated, nil
}

func (m *Manager) releaseCommentFilesInTx(ctx context.Context, commentID string) error {
	if err := m.repo.DeleteCommentFiles(ctx, commentID); err != nil {
		return fmt.Errorf("delete comment files for %s: %w", commentID, err)
	}
	if m.files != nil {
		if err := m.files.ReleaseOwner(ctx, "issue_comment", commentID); err != nil {
			return fmt.Errorf("release filestore refs for comment %s: %w", commentID, err)
		}
	}
	return nil
}

func (m *Manager) softDeleteCommentInTx(ctx context.Context, commentID string) error {
	softDeleted, err := m.repo.SoftDeleteComment(ctx, commentID, m.clock.Now().UTC())
	if err != nil {
		return fmt.Errorf("soft delete comment %s: %w", commentID, err)
	}
	published := softDeleted
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishCommentUpdated(postCtx, &published)
	})
	return nil
}

func (m *Manager) hardDeleteCommentInTx(ctx context.Context, issueID, commentID string) error {
	deleted, err := m.repo.HardDeleteComment(ctx, commentID)
	if err != nil {
		return fmt.Errorf("hard delete comment %s: %w", commentID, err)
	}
	if !deleted {
		return contract.ErrIssueCommentNotFound
	}
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishCommentDeleted(postCtx, issueID, commentID)
	})
	return nil
}

func (m *Manager) resolveParentCommentIDInTx(ctx context.Context, issueID string, rawParent *string) (string, error) {
	if rawParent == nil || strings.TrimSpace(*rawParent) == "" {
		return "", nil
	}
	parent, err := m.repo.GetComment(ctx, strings.TrimSpace(*rawParent))
	if err != nil || parent.IssueID != issueID {
		return "", contract.ErrInvalidIssueComment
	}
	// Keep threads flat (single-level nesting): replying to a reply attaches to its root parent.
	if parent.ParentID != "" {
		return parent.ParentID, nil
	}
	return parent.ID, nil
}

func (m *Manager) recordCommentActivityInTx(
	ctx context.Context,
	issueID string,
	commentID string,
	authorKind contract.ActorKind,
	authorID string,
	now time.Time,
) (contract.IssueActivity, error) {
	actID, err := m.ids.New()
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("generate comment activity id: %w", err)
	}
	details, err := json.Marshal(map[string]any{"comment_id": commentID})
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("encode comment activity details: %w", err)
	}
	act, err := m.repo.CreateActivity(ctx, &contract.IssueActivity{
		ID:        actID.String(),
		IssueID:   issueID,
		ActorKind: authorKind,
		ActorID:   authorID,
		Action:    contract.ActionCommentAdded,
		Details:   string(details),
		CreatedAt: now,
	})
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("insert comment activity: %w", err)
	}
	return act, nil
}

func (m *Manager) createCommentInTx(
	ctx context.Context,
	input *contract.CreateCommentInput,
	content string,
	authorKind contract.ActorKind,
	files []contract.FileRef,
	paths []contract.PathRef,
) (contract.IssueComment, error) {
	issue, err := m.repo.GetIssue(ctx, input.IssueID)
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("load issue %s: %w", input.IssueID, err)
	}
	if issue.ArchivedAt != nil {
		return contract.IssueComment{}, contract.ErrIssueArchived
	}
	parentID, err := m.resolveParentCommentIDInTx(ctx, issue.ID, input.ParentID)
	if err != nil {
		return contract.IssueComment{}, err
	}
	id, err := m.ids.New()
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("generate comment id: %w", err)
	}
	now := m.clock.Now().UTC()
	created, err := m.repo.CreateComment(ctx, &contract.IssueComment{
		ID:           id.String(),
		IssueID:      issue.ID,
		ParentID:     parentID,
		AuthorKind:   authorKind,
		AuthorID:     strings.TrimSpace(input.AuthorID),
		SourceTaskID: strings.TrimSpace(input.SourceTaskID),
		Content:      content,
		Paths:        paths,
		Revision:     1,
		CreatedAt:    now,
		UpdatedAt:    now,
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("insert comment: %w", err)
	}
	if len(files) > 0 {
		if err := m.syncCommentFilesInTx(ctx, created.ID, files, now); err != nil {
			return contract.IssueComment{}, err
		}
		created.Files = files
	}
	seq, err := m.repo.NextIssueListSeq(ctx)
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("allocate issue list seq on comment: %w", err)
	}
	if _, err := m.repo.TouchIssueActivity(ctx, issue.ID, seq, now); err != nil {
		return contract.IssueComment{}, fmt.Errorf("touch issue activity on comment: %w", err)
	}
	act, err := m.recordCommentActivityInTx(ctx, issue.ID, created.ID, authorKind, created.AuthorID, now)
	if err != nil {
		return contract.IssueComment{}, err
	}
	if t := m.executionTrigger(); t != nil && authorKind == contract.ActorKindUser {
		if err := t.OnCommentCreatedInTx(ctx, &issue, &created); err != nil {
			return contract.IssueComment{}, fmt.Errorf("trigger execution from comment: %w", err)
		}
	}
	publishedComment := created
	publishedAct := act
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishCommentCreated(postCtx, &publishedComment)
		m.publisher.PublishActivityCreated(postCtx, &publishedAct)
	})
	return created, nil
}

func (m *Manager) syncCommentFilesInTx(ctx context.Context, commentID string, files []contract.FileRef, now time.Time) error {
	if err := m.repo.ReplaceCommentFiles(ctx, commentID, files, now); err != nil {
		return fmt.Errorf("replace comment file rows: %w", err)
	}
	if m.files == nil {
		return nil
	}
	ids := make([]string, 0, len(files))
	for _, f := range files {
		ids = append(ids, f.ID)
	}
	if err := m.files.ReplaceOwnerFiles(ctx, "issue_comment", commentID, ids); err != nil {
		return fmt.Errorf("retain comment files in filestore: %w", err)
	}
	return nil
}

func (m *Manager) resolveFiles(ctx context.Context, fileIDs []string) ([]contract.FileRef, error) {
	if len(fileIDs) == 0 {
		return nil, nil
	}
	seen := make(map[string]bool, len(fileIDs))
	unique := make([]string, 0, len(fileIDs))
	for _, raw := range fileIDs {
		id := strings.TrimSpace(raw)
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		unique = append(unique, id)
	}
	if len(unique) == 0 {
		return nil, nil
	}
	if m.files == nil {
		out := make([]contract.FileRef, 0, len(unique))
		for _, id := range unique {
			out = append(out, contract.FileRef{ID: id})
		}
		return out, nil
	}
	refs, err := m.files.ResolveFiles(ctx, unique)
	if err != nil {
		return nil, fmt.Errorf("resolve comment files: %w", err)
	}
	return refs, nil
}

func (m *Manager) validatePaths(paths []contract.PathRef) ([]contract.PathRef, error) {
	if len(paths) == 0 {
		return nil, nil
	}
	if len(paths) > maxPathsPerComment {
		return nil, contract.ErrInvalidIssueFile
	}
	if m.paths == nil {
		return paths, nil
	}
	validated, err := m.paths.ValidatePaths(paths)
	if err != nil {
		return nil, fmt.Errorf("validate comment paths: %w", err)
	}
	return validated, nil
}

func (m *Manager) executionTrigger() ExecutionTrigger {
	m.hookMu.RLock()
	defer m.hookMu.RUnlock()
	return m.trigger
}
