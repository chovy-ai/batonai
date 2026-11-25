package comment_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestCommentLifecycleSoftVsHardDeleteAndTrigger(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newMemCommentRepo()
	repo.issues["iss-1"] = contract.Issue{
		ID:           "iss-1",
		Status:       contract.StatusTodo,
		AssigneeKind: contract.AssigneeKindAgent,
		AssigneeID:   "agent-1",
	}
	files := &fakeFileStorage{
		known:    map[string]contract.FileRef{"f1": {ID: "f1", Name: "log.txt", MimeType: "text/plain", Size: 12}},
		retained: make(map[string][]string),
	}
	pub := &fakeCommentPublisher{}
	trig := &fakeTrigger{}
	tx := &memCommentTx{}

	mgr := comment.New(repo, fakePathValidator{}, files, pub, tx, clock.System{}, idgen.UUIDv7{})
	mgr.SetExecutionTrigger(trig)

	// Create root comment with attachment -> triggers execution hook.
	root, err := mgr.CreateComment(ctx, &contract.CreateCommentInput{
		IssueID:    "iss-1",
		AuthorKind: contract.ActorKindUser,
		Content:    "Please investigate the crash log",
		FileIDs:    []string{"f1"},
	})
	if err != nil {
		t.Fatalf("create root comment: %v", err)
	}
	if len(root.Files) != 1 || root.Files[0].ID != "f1" {
		t.Fatalf("expected attached file f1, got %+v", root.Files)
	}
	if len(trig.calls) != 1 || trig.calls[0] != root.ID {
		t.Fatalf("expected execution trigger on user comment, got %+v", trig.calls)
	}
	if len(files.retained["issue_comment:"+root.ID]) != 1 {
		t.Fatalf("expected file retained for comment")
	}

	// Create reply comment.
	parentID := root.ID
	reply, err := mgr.CreateComment(ctx, &contract.CreateCommentInput{
		IssueID:      "iss-1",
		ParentID:     &parentID,
		AuthorKind:   contract.ActorKindAgent,
		AuthorID:     "agent-1",
		SourceTaskID: "task-1",
		Content:      "Found the null pointer.",
	})
	if err != nil {
		t.Fatalf("create reply comment: %v", err)
	}

	// Resolve and unresolve thread.
	resolved, err := mgr.ResolveComment(ctx, root.ID, true)
	if err != nil || resolved.ResolvedAt == nil {
		t.Fatalf("resolve comment: %+v, %v", resolved, err)
	}

	// Delete root comment (has reply) -> soft delete placeholder, files released immediately.
	if err := mgr.DeleteComment(ctx, root.ID); err != nil {
		t.Fatalf("soft delete root comment: %v", err)
	}
	afterSoft, err := repo.GetComment(ctx, root.ID)
	if err != nil {
		t.Fatalf("get soft deleted comment: %v", err)
	}
	if afterSoft.DeletedAt == nil || afterSoft.Content != "" {
		t.Fatalf("expected soft-deleted placeholder, got %+v", afterSoft)
	}
	if len(files.retained["issue_comment:"+root.ID]) != 0 {
		t.Fatalf("expected files released on soft delete")
	}

	// Editing a soft-deleted comment fails.
	if _, err := mgr.UpdateComment(ctx, root.ID, contract.UpdateCommentPatch{Content: "edit"}); !errors.Is(err, contract.ErrIssueCommentNotFound) {
		t.Fatalf("expected ErrIssueCommentNotFound editing deleted comment, got %v", err)
	}

	// Delete leaf reply -> hard deleted.
	if err := mgr.DeleteComment(ctx, reply.ID); err != nil {
		t.Fatalf("hard delete leaf reply: %v", err)
	}
	if _, err := repo.GetComment(ctx, reply.ID); !errors.Is(err, contract.ErrIssueCommentNotFound) {
		t.Fatalf("expected reply to be hard deleted, got %v", err)
	}
}

type memCommentTx struct {
	after []func(context.Context)
}

func (t *memCommentTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	hooks := t.after
	t.after = nil
	for _, h := range hooks {
		h(ctx)
	}
	return nil
}

func (t *memCommentTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

func (t *memCommentTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type fakePathValidator struct{}

func (fakePathValidator) ValidatePaths(paths []contract.PathRef) ([]contract.PathRef, error) {
	return paths, nil
}

type fakeFileStorage struct {
	known    map[string]contract.FileRef
	retained map[string][]string
}

func (f *fakeFileStorage) ResolveFiles(_ context.Context, fileIDs []string) ([]contract.FileRef, error) {
	out := make([]contract.FileRef, 0, len(fileIDs))
	for _, id := range fileIDs {
		ref, ok := f.known[id]
		if !ok {
			return nil, errors.New("unknown file")
		}
		out = append(out, ref)
	}
	return out, nil
}

func (f *fakeFileStorage) ReplaceOwnerFiles(_ context.Context, ownerKind, ownerID string, fileIDs []string) error {
	f.retained[ownerKind+":"+ownerID] = append([]string(nil), fileIDs...)
	return nil
}

func (f *fakeFileStorage) ReleaseOwner(_ context.Context, ownerKind, ownerID string) error {
	delete(f.retained, ownerKind+":"+ownerID)
	return nil
}

type fakeCommentPublisher struct {
	created []string
	updated []string
	deleted []string
}

func (p *fakeCommentPublisher) PublishCommentCreated(_ context.Context, item *contract.IssueComment) {
	p.created = append(p.created, item.ID)
}

func (p *fakeCommentPublisher) PublishCommentUpdated(_ context.Context, item *contract.IssueComment) {
	p.updated = append(p.updated, item.ID)
}

func (p *fakeCommentPublisher) PublishCommentDeleted(_ context.Context, _, commentID string) {
	p.deleted = append(p.deleted, commentID)
}

func (p *fakeCommentPublisher) PublishActivityCreated(_ context.Context, _ *contract.IssueActivity) {}

type fakeTrigger struct {
	calls []string
}

func (t *fakeTrigger) OnCommentCreatedInTx(_ context.Context, _ *contract.Issue, c *contract.IssueComment) error {
	t.calls = append(t.calls, c.ID)
	return nil
}

type memCommentRepo struct {
	issues     map[string]contract.Issue
	comments   map[string]contract.IssueComment
	files      map[string][]contract.FileRef
	activities []contract.IssueActivity
	seq        int64
}

func newMemCommentRepo() *memCommentRepo {
	return &memCommentRepo{
		issues:   make(map[string]contract.Issue),
		comments: make(map[string]contract.IssueComment),
		files:    make(map[string][]contract.FileRef),
	}
}

func (r *memCommentRepo) GetIssue(_ context.Context, issueID string) (contract.Issue, error) {
	item, ok := r.issues[issueID]
	if !ok {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	return item, nil
}

func (r *memCommentRepo) NextIssueListSeq(_ context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *memCommentRepo) TouchIssueActivity(_ context.Context, issueID string, listSeq int64, at time.Time) (contract.Issue, error) {
	item := r.issues[issueID]
	item.ListSeq = listSeq
	item.LastActivityAt = at
	item.UpdatedAt = at
	r.issues[issueID] = item
	return item, nil
}

func (r *memCommentRepo) ListCommentsByIssue(_ context.Context, issueID string) ([]contract.IssueComment, error) {
	var out []contract.IssueComment
	for id := range r.comments {
		if r.comments[id].IssueID == issueID {
			out = append(out, r.comments[id])
		}
	}
	return out, nil
}

func (r *memCommentRepo) ListRecentCommentsByIssue(_ context.Context, issueID string, limit int) ([]contract.IssueComment, error) {
	var out []contract.IssueComment
	for id := range r.comments {
		c := r.comments[id]
		if c.IssueID == issueID && c.DeletedAt == nil {
			out = append(out, c)
		}
	}
	if limit > 0 && len(out) > limit {
		out = out[:limit]
	}
	return out, nil
}

func (r *memCommentRepo) GetComment(_ context.Context, commentID string) (contract.IssueComment, error) {
	c, ok := r.comments[commentID]
	if !ok {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	return c, nil
}

func (r *memCommentRepo) CountReplies(_ context.Context, parentCommentID string) (int, error) {
	n := 0
	for id := range r.comments {
		if r.comments[id].ParentID == parentCommentID {
			n++
		}
	}
	return n, nil
}

func (r *memCommentRepo) CreateComment(_ context.Context, item *contract.IssueComment) (contract.IssueComment, error) {
	r.comments[item.ID] = *item
	return *item, nil
}

func (r *memCommentRepo) UpdateComment(_ context.Context, commentID, content string, paths []contract.PathRef, updatedAt time.Time) (contract.IssueComment, error) {
	c := r.comments[commentID]
	c.Content = content
	c.Paths = paths
	c.UpdatedAt = updatedAt
	r.comments[commentID] = c
	return c, nil
}

func (r *memCommentRepo) SetCommentResolved(_ context.Context, commentID string, resolvedAt *time.Time, updatedAt time.Time) (contract.IssueComment, error) {
	c := r.comments[commentID]
	c.ResolvedAt = resolvedAt
	c.UpdatedAt = updatedAt
	r.comments[commentID] = c
	return c, nil
}

func (r *memCommentRepo) SoftDeleteComment(_ context.Context, commentID string, deletedAt time.Time) (contract.IssueComment, error) {
	c := r.comments[commentID]
	c.Content = ""
	c.Paths = nil
	c.DeletedAt = &deletedAt
	c.UpdatedAt = deletedAt
	r.comments[commentID] = c
	return c, nil
}

func (r *memCommentRepo) HardDeleteComment(_ context.Context, commentID string) (bool, error) {
	if _, ok := r.comments[commentID]; !ok {
		return false, nil
	}
	delete(r.comments, commentID)
	return true, nil
}

func (r *memCommentRepo) ListCommentFiles(_ context.Context, commentID string) ([]contract.FileRef, error) {
	return append([]contract.FileRef(nil), r.files[commentID]...), nil
}

func (r *memCommentRepo) ListCommentFilesByIssue(_ context.Context, _ string) (map[string][]contract.FileRef, error) {
	return r.files, nil
}

func (r *memCommentRepo) ReplaceCommentFiles(_ context.Context, commentID string, files []contract.FileRef, _ time.Time) error {
	r.files[commentID] = append([]contract.FileRef(nil), files...)
	return nil
}

func (r *memCommentRepo) DeleteCommentFiles(_ context.Context, commentID string) error {
	delete(r.files, commentID)
	return nil
}

func (r *memCommentRepo) CreateActivity(_ context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	r.activities = append(r.activities, *item)
	return *item, nil
}

func (r *memCommentRepo) ListActivitiesByIssue(_ context.Context, issueID string) ([]contract.IssueActivity, error) {
	var out []contract.IssueActivity
	for i := range r.activities {
		if r.activities[i].IssueID == issueID {
			out = append(out, r.activities[i])
		}
	}
	return out, nil
}
