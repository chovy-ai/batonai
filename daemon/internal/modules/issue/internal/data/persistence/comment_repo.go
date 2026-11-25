package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
)

// CommentRepo implements comment.Repository over SQLite.
type CommentRepo struct {
	store store.Store
}

var _ comment.Repository = (*CommentRepo)(nil)

// NewCommentRepo constructs a SQLite-backed issue comment and activity repository.
func NewCommentRepo(storage store.Store) *CommentRepo {
	return &CommentRepo{store: storage}
}

// GetIssue loads an issue row by ID.
func (r *CommentRepo) GetIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	row, err := r.queries(ctx).GetIssue(ctx, issueID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	if err != nil {
		return contract.Issue{}, fmt.Errorf("get issue row %s: %w", issueID, err)
	}
	return issueFromRow(&row)
}

// NextIssueListSeq allocates the next global issue list sequence number.
func (r *CommentRepo) NextIssueListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).NextIssueListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("allocate issue list seq: %w", err)
	}
	return seq, nil
}

// TouchIssueActivity advances an issue's list_seq, last_activity_at, and updated_at.
func (r *CommentRepo) TouchIssueActivity(ctx context.Context, issueID string, listSeq int64, at time.Time) (contract.Issue, error) {
	ts := at.UTC().UnixMilli()
	row, err := r.queries(ctx).TouchIssueListSeq(ctx, TouchIssueListSeqParams{
		ListSeq:        listSeq,
		LastActivityAt: ts,
		UpdatedAt:      ts,
		ID:             issueID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	if err != nil {
		return contract.Issue{}, fmt.Errorf("touch issue %s activity: %w", issueID, err)
	}
	return issueFromRow(&row)
}

// ListCommentsByIssue returns all comments (including soft-deleted placeholders) ordered oldest-first.
func (r *CommentRepo) ListCommentsByIssue(ctx context.Context, issueID string) ([]contract.IssueComment, error) {
	rows, err := r.queries(ctx).ListCommentsByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list comments for issue %s: %w", issueID, err)
	}
	out := make([]contract.IssueComment, 0, len(rows))
	for i := range rows {
		item, err := commentFromRow(&rows[i])
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}

// ListRecentCommentsByIssue returns up to limit newest non-deleted comments.
func (r *CommentRepo) ListRecentCommentsByIssue(ctx context.Context, issueID string, limit int) ([]contract.IssueComment, error) {
	rows, err := r.queries(ctx).ListRecentCommentsByIssue(ctx, ListRecentCommentsByIssueParams{
		IssueID: issueID,
		Limit:   int64(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list recent comments for issue %s: %w", issueID, err)
	}
	out := make([]contract.IssueComment, 0, len(rows))
	for i := range rows {
		item, err := commentFromRow(&rows[i])
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}

// GetComment loads a single comment row by ID.
func (r *CommentRepo) GetComment(ctx context.Context, commentID string) (contract.IssueComment, error) {
	row, err := r.queries(ctx).GetComment(ctx, commentID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("get comment %s: %w", commentID, err)
	}
	return commentFromRow(&row)
}

// CountReplies returns the number of child replies referencing parentCommentID.
func (r *CommentRepo) CountReplies(ctx context.Context, parentCommentID string) (int, error) {
	n, err := r.queries(ctx).CountCommentReplies(ctx, nullString(parentCommentID))
	if err != nil {
		return 0, fmt.Errorf("count replies for comment %s: %w", parentCommentID, err)
	}
	return int(n), nil
}

// CreateComment inserts a new comment row.
func (r *CommentRepo) CreateComment(ctx context.Context, item *contract.IssueComment) (contract.IssueComment, error) {
	pathsJSON, err := encodeJSON(item.Paths)
	if err != nil {
		return contract.IssueComment{}, err
	}
	row, err := r.queries(ctx).CreateComment(ctx, CreateCommentParams{
		ID:           item.ID,
		IssueID:      item.IssueID,
		ParentID:     nullString(item.ParentID),
		AuthorKind:   string(item.AuthorKind),
		AuthorID:     item.AuthorID,
		SourceTaskID: nullString(item.SourceTaskID),
		Content:      item.Content,
		Paths:        pathsJSON,
		ResolvedAt:   nullTime(item.ResolvedAt),
		DeletedAt:    nullTime(item.DeletedAt),
		Revision:     item.Revision,
		CreatedAt:    item.CreatedAt.UTC().UnixMilli(),
		UpdatedAt:    item.UpdatedAt.UTC().UnixMilli(),
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("insert comment row: %w", err)
	}
	return commentFromRow(&row)
}

// UpdateComment updates a comment's content, paths, revision, and updated_at.
func (r *CommentRepo) UpdateComment(ctx context.Context, commentID, content string, paths []contract.PathRef, updatedAt time.Time) (contract.IssueComment, error) {
	pathsJSON, err := encodeJSON(paths)
	if err != nil {
		return contract.IssueComment{}, err
	}
	row, err := r.queries(ctx).UpdateComment(ctx, UpdateCommentParams{
		Content:   content,
		Paths:     pathsJSON,
		UpdatedAt: updatedAt.UTC().UnixMilli(),
		ID:        commentID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("update comment %s: %w", commentID, err)
	}
	return commentFromRow(&row)
}

// SetCommentResolved marks or unmarks a comment thread as resolved.
func (r *CommentRepo) SetCommentResolved(ctx context.Context, commentID string, resolvedAt *time.Time, updatedAt time.Time) (contract.IssueComment, error) {
	row, err := r.queries(ctx).SetCommentResolved(ctx, SetCommentResolvedParams{
		ResolvedAt: nullTime(resolvedAt),
		UpdatedAt:  updatedAt.UTC().UnixMilli(),
		ID:         commentID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("set comment resolved %s: %w", commentID, err)
	}
	return commentFromRow(&row)
}

// SoftDeleteComment replaces content with an empty placeholder and sets deleted_at.
func (r *CommentRepo) SoftDeleteComment(ctx context.Context, commentID string, deletedAt time.Time) (contract.IssueComment, error) {
	ts := deletedAt.UTC().UnixMilli()
	row, err := r.queries(ctx).SoftDeleteComment(ctx, SoftDeleteCommentParams{
		DeletedAt: sql.NullInt64{Int64: ts, Valid: true},
		UpdatedAt: ts,
		ID:        commentID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("soft delete comment %s: %w", commentID, err)
	}
	return commentFromRow(&row)
}

// HardDeleteComment removes a comment row permanently.
func (r *CommentRepo) HardDeleteComment(ctx context.Context, commentID string) (bool, error) {
	n, err := r.queries(ctx).HardDeleteComment(ctx, commentID)
	if err != nil {
		return false, fmt.Errorf("hard delete comment %s: %w", commentID, err)
	}
	return n > 0, nil
}

// ListCommentFiles returns file attachments for one comment.
func (r *CommentRepo) ListCommentFiles(ctx context.Context, commentID string) ([]contract.FileRef, error) {
	rows, err := r.queries(ctx).ListCommentFiles(ctx, commentID)
	if err != nil {
		return nil, fmt.Errorf("list comment files %s: %w", commentID, err)
	}
	out := make([]contract.FileRef, 0, len(rows))
	for i := range rows {
		out = append(out, commentFileFromRow(&rows[i]))
	}
	return out, nil
}

// ListCommentFilesByIssue returns non-deleted comment file attachments grouped by comment ID.
func (r *CommentRepo) ListCommentFilesByIssue(ctx context.Context, issueID string) (map[string][]contract.FileRef, error) {
	rows, err := r.queries(ctx).ListCommentFilesByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list comment files for issue %s: %w", issueID, err)
	}
	out := make(map[string][]contract.FileRef)
	for i := range rows {
		out[rows[i].CommentID] = append(out[rows[i].CommentID], commentFileFromRow(&rows[i]))
	}
	return out, nil
}

// ReplaceCommentFiles replaces all file rows attached to commentID.
func (r *CommentRepo) ReplaceCommentFiles(ctx context.Context, commentID string, files []contract.FileRef, createdAt time.Time) error {
	q := r.queries(ctx)
	if err := q.DeleteCommentFiles(ctx, commentID); err != nil {
		return fmt.Errorf("clear comment files %s: %w", commentID, err)
	}
	ts := createdAt.UTC().UnixMilli()
	for idx, f := range files {
		if err := q.InsertCommentFile(ctx, InsertCommentFileParams{
			CommentID: commentID,
			FileID:    f.ID,
			Name:      f.Name,
			MimeType:  f.MimeType,
			Size:      f.Size,
			Position:  int64(idx),
			CreatedAt: ts,
		}); err != nil {
			return fmt.Errorf("insert comment file %s: %w", f.ID, err)
		}
	}
	return nil
}

// DeleteCommentFiles removes all file rows attached to commentID.
func (r *CommentRepo) DeleteCommentFiles(ctx context.Context, commentID string) error {
	if err := r.queries(ctx).DeleteCommentFiles(ctx, commentID); err != nil {
		return fmt.Errorf("delete comment files %s: %w", commentID, err)
	}
	return nil
}

// CreateActivity inserts an audit activity row.
func (r *CommentRepo) CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	row, err := r.queries(ctx).CreateActivity(ctx, CreateActivityParams{
		ID:        item.ID,
		IssueID:   item.IssueID,
		ActorKind: string(item.ActorKind),
		ActorID:   item.ActorID,
		Action:    item.Action,
		Details:   item.Details,
		CreatedAt: item.CreatedAt.UTC().UnixMilli(),
	})
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("insert issue activity: %w", err)
	}
	return activityFromRow(&row), nil
}

// ListActivitiesByIssue returns chronological audit activities for an issue.
func (r *CommentRepo) ListActivitiesByIssue(ctx context.Context, issueID string) ([]contract.IssueActivity, error) {
	rows, err := r.queries(ctx).ListActivitiesByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list activities for issue %s: %w", issueID, err)
	}
	out := make([]contract.IssueActivity, 0, len(rows))
	for i := range rows {
		out = append(out, activityFromRow(&rows[i]))
	}
	return out, nil
}

func (r *CommentRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}
