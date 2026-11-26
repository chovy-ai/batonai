package board_test

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestBoardCRUDStatusRevisionOptimisticLockAndTriggers(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newBoardFixture()

	// Create backlog issue assigned to agent -> must NOT auto-enqueue.
	agentKind := contract.AssigneeKindAgent
	agentID := "agent-1"
	backlog := contract.StatusBacklog
	iss, err := f.mgr.CreateIssue(ctx, &contract.CreateIssueInput{
		Title:        "Investigate latency",
		Status:       &backlog,
		AssigneeKind: &agentKind,
		AssigneeID:   &agentID,
	})
	if err != nil {
		t.Fatalf("create backlog issue: %v", err)
	}
	if iss.Number != 1 || iss.Revision != 1 || iss.StatusRevision != 1 {
		t.Fatalf("unexpected initial revisions: %+v", iss)
	}
	if len(f.hooks.enqueued) != 0 {
		t.Fatalf("backlog issue must not auto-enqueue, got %+v", f.hooks.enqueued)
	}

	// Non-status edit increments Revision but keeps StatusRevision unchanged.
	newTitle := "Investigate p99 latency"
	rev1 := iss.Revision
	updated, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{
		Title:            &newTitle,
		ExpectedRevision: &rev1,
	})
	if err != nil {
		t.Fatalf("update title: %v", err)
	}
	if updated.Revision != 2 || updated.StatusRevision != 1 {
		t.Fatalf("expected rev=2 statusRev=1, got rev=%d statusRev=%d", updated.Revision, updated.StatusRevision)
	}

	// Stale ExpectedRevision fails with ErrIssueConflict.
	if _, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{
		Title:            &newTitle,
		ExpectedRevision: &rev1,
	}); !errors.Is(err, contract.ErrIssueConflict) {
		t.Fatalf("expected ErrIssueConflict, got %v", err)
	}

	// Move backlog -> todo increments StatusRevision AND auto-enqueues.
	moved, err := f.mgr.MoveIssue(ctx, iss.ID, contract.StatusTodo, 1000, &updated.Revision)
	if err != nil {
		t.Fatalf("move to todo: %v", err)
	}
	if moved.Status != contract.StatusTodo || moved.StatusRevision != 2 {
		t.Fatalf("unexpected moved state: %+v", moved)
	}
	if len(f.hooks.enqueued) != 1 || f.hooks.enqueued[0] != iss.ID+":agent-1" {
		t.Fatalf("expected auto-enqueue on backlog->todo, got %+v", f.hooks.enqueued)
	}

	// Move todo -> cancelled triggers cancellation hook.
	cancelled, err := f.mgr.MoveIssue(ctx, iss.ID, contract.StatusCancelled, 1000, nil)
	if err != nil {
		t.Fatalf("move to cancelled: %v", err)
	}
	if cancelled.Status != contract.StatusCancelled || len(f.hooks.cancelled) != 1 {
		t.Fatalf("expected cancel hook on terminal transition, cancelled=%+v", f.hooks.cancelled)
	}
}

func TestBoardPinUnpinAndArchiveClearsPin(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newBoardFixture()

	iss, err := f.mgr.CreateIssue(ctx, &contract.CreateIssueInput{Title: "Pin me"})
	if err != nil {
		t.Fatalf("create issue: %v", err)
	}
	if iss.PinnedAt != nil {
		t.Fatalf("expected new issue unpinned, got %v", iss.PinnedAt)
	}

	pinTrue := true
	pinned, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{Pinned: &pinTrue})
	if err != nil {
		t.Fatalf("pin issue: %v", err)
	}
	if pinned.PinnedAt == nil {
		t.Fatal("expected PinnedAt to be set")
	}
	firstPinnedAt := *pinned.PinnedAt

	// Pinning again keeps original PinnedAt timestamp.
	pinnedAgain, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{Pinned: &pinTrue})
	if err != nil {
		t.Fatalf("re-pin issue: %v", err)
	}
	if pinnedAgain.PinnedAt == nil || !pinnedAgain.PinnedAt.Equal(firstPinnedAt) {
		t.Fatalf("expected original PinnedAt %v, got %v", firstPinnedAt, pinnedAgain.PinnedAt)
	}

	pinFalse := false
	unpinned, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{Pinned: &pinFalse})
	if err != nil {
		t.Fatalf("unpin issue: %v", err)
	}
	if unpinned.PinnedAt != nil {
		t.Fatalf("expected PinnedAt cleared, got %v", unpinned.PinnedAt)
	}

	// Re-pin then archive clears PinnedAt.
	if _, err := f.mgr.UpdateIssue(ctx, iss.ID, &contract.UpdateIssuePatch{Pinned: &pinTrue}); err != nil {
		t.Fatalf("re-pin before archive: %v", err)
	}
	archived, err := f.mgr.ArchiveIssue(ctx, iss.ID)
	if err != nil {
		t.Fatalf("archive issue: %v", err)
	}
	if archived.PinnedAt != nil {
		t.Fatalf("expected archive to clear PinnedAt, got %v", archived.PinnedAt)
	}
}

func TestBoardParentCycleLabelPruningAndProjectDeletion(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newBoardFixture()
	f.projects.existing["proj-a"] = true
	f.projects.existing["proj-b"] = true

	projA := "proj-a"
	projB := "proj-b"
	globalLbl, err := f.mgr.CreateLabel(ctx, contract.CreateLabelInput{Name: "Global"})
	if err != nil {
		t.Fatalf("create global label: %v", err)
	}
	scopedLbl, err := f.mgr.CreateLabel(ctx, contract.CreateLabelInput{ProjectID: &projA, Name: "OnlyA"})
	if err != nil {
		t.Fatalf("create project label: %v", err)
	}

	parent, err := f.mgr.CreateIssue(ctx, &contract.CreateIssueInput{
		ProjectID: &projA,
		Title:     "Parent issue",
		LabelIDs:  []string{globalLbl.ID, scopedLbl.ID},
	})
	if err != nil {
		t.Fatalf("create parent: %v", err)
	}
	child, err := f.mgr.CreateIssue(ctx, &contract.CreateIssueInput{
		ProjectID:     &projA,
		ParentIssueID: &parent.ID,
		Title:         "Child issue",
	})
	if err != nil {
		t.Fatalf("create child: %v", err)
	}

	// Setting parent.ParentIssueID = child.ID must fail with cycle error.
	if _, err := f.mgr.UpdateIssue(ctx, parent.ID, &contract.UpdateIssuePatch{
		ParentIssueID: &child.ID,
	}); !errors.Is(err, contract.ErrIssueParentCycle) {
		t.Fatalf("expected ErrIssueParentCycle, got %v", err)
	}

	// Moving parent from proj-a to proj-b prunes proj-a scoped label but keeps global label.
	moved, err := f.mgr.UpdateIssue(ctx, parent.ID, &contract.UpdateIssuePatch{ProjectID: &projB})
	if err != nil {
		t.Fatalf("move project: %v", err)
	}
	if len(moved.Labels) != 1 || moved.Labels[0].ID != globalLbl.ID {
		t.Fatalf("expected only global label retained, got %+v", moved.Labels)
	}

	// HandleProjectDeleted detaches remaining issues in proj-a and removes proj-a labels.
	if err := f.mgr.HandleProjectDeleted(ctx, projA); err != nil {
		t.Fatalf("handle project deleted: %v", err)
	}
	reloadedChild, err := f.mgr.GetIssue(ctx, child.ID)
	if err != nil {
		t.Fatalf("get detached child: %v", err)
	}
	if reloadedChild.ProjectID != "" {
		t.Fatalf("expected child detached from deleted project, got %q", reloadedChild.ProjectID)
	}
	if _, err := f.repo.GetLabel(ctx, scopedLbl.ID); !errors.Is(err, contract.ErrIssueLabelNotFound) {
		t.Fatalf("expected proj-a label deleted, got %v", err)
	}
}

type boardFixture struct {
	repo     *memBoardRepo
	projects *fakeProjects
	agents   *fakeAgents
	hooks    *fakeHooks
	mgr      *board.Manager
}

func newBoardFixture() *boardFixture {
	repo := newMemBoardRepo()
	tx := &memTx{}
	clk := clock.System{}
	ids := idgen.UUIDv7{}
	projects := &fakeProjects{existing: make(map[string]bool)}
	agents := &fakeAgents{active: map[string]bool{"agent-1": true}}
	lblMgr := label.New(repo, projects, tx, clk, ids)
	mgr := board.New(repo, lblMgr, projects, agents, nil, nil, fakePub{}, tx, clk, ids)
	hooks := &fakeHooks{}
	mgr.SetExecutionHooks(hooks)
	return &boardFixture{repo: repo, projects: projects, agents: agents, hooks: hooks, mgr: mgr}
}

type memTx struct {
	after []func(context.Context)
}

func (t *memTx) InTx(ctx context.Context, fn func(context.Context) error) error {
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

func (t *memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

func (t *memTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type fakeProjects struct{ existing map[string]bool }

func (p *fakeProjects) VerifyProjectExists(_ context.Context, projectID string) error {
	if !p.existing[projectID] {
		return errors.New("project not found")
	}
	return nil
}

type fakeAgents struct{ active map[string]bool }

func (a *fakeAgents) VerifyActiveAgent(_ context.Context, agentID string) error {
	if !a.active[agentID] {
		return contract.ErrIssueAssigneeUnavailable
	}
	return nil
}

type fakePub struct{}

func (fakePub) PublishIssueUpdated(_ context.Context, _ int64, _ *contract.Issue) {}
func (fakePub) PublishIssueDeleted(_ context.Context, _ string, _ int64)          {}
func (fakePub) PublishActivityCreated(_ context.Context, _ *contract.IssueActivity) {
}

type fakeHooks struct {
	enqueued  []string
	cancelled []string
}

func (h *fakeHooks) EnqueueInTx(_ context.Context, issue *contract.Issue, agentID string, _ contract.TriggerKind, _ string, _ bool) (contract.IssueTask, error) {
	h.enqueued = append(h.enqueued, issue.ID+":"+agentID)
	return contract.IssueTask{ID: "task-" + issue.ID, IssueID: issue.ID, AgentID: agentID, Status: contract.TaskStatusQueued}, nil
}

func (h *fakeHooks) CancelForIssueInTx(_ context.Context, issueID, _ string) (bool, error) {
	h.cancelled = append(h.cancelled, issueID)
	return false, nil
}

func (h *fakeHooks) PrepareIssueDeleteInTx(_ context.Context, _ string) ([]func(context.Context) error, error) {
	return nil, nil
}

func (h *fakeHooks) RemoveWorktreeAfterCommit(_ context.Context, _ *contract.Issue) {}

type memBoardRepo struct {
	statuses    map[string]contract.IssueStatus
	issues      map[string]contract.Issue
	labels      map[string]contract.IssueLabel
	issueLabels map[string][]string
	issueFiles  map[string][]contract.FileRef
	seq         int64
	num         int64
}

func newMemBoardRepo() *memBoardRepo {
	return &memBoardRepo{
		statuses: map[string]contract.IssueStatus{
			contract.StatusBacklog:    {Key: contract.StatusBacklog, Category: contract.CategoryUnstarted},
			contract.StatusTodo:       {Key: contract.StatusTodo, Category: contract.CategoryUnstarted},
			contract.StatusInProgress: {Key: contract.StatusInProgress, Category: contract.CategoryStarted},
			contract.StatusInReview:   {Key: contract.StatusInReview, Category: contract.CategoryStarted},
			contract.StatusBlocked:    {Key: contract.StatusBlocked, Category: contract.CategoryStarted},
			contract.StatusDone:       {Key: contract.StatusDone, Category: contract.CategoryDone},
			contract.StatusCancelled:  {Key: contract.StatusCancelled, Category: contract.CategoryClosed},
		},
		issues:      make(map[string]contract.Issue),
		labels:      make(map[string]contract.IssueLabel),
		issueLabels: make(map[string][]string),
		issueFiles:  make(map[string][]contract.FileRef),
	}
}

func (r *memBoardRepo) NextIssueNumber(_ context.Context) (int64, error) {
	r.num++
	return r.num, nil
}

func (r *memBoardRepo) NextIssueListSeq(_ context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *memBoardRepo) CurrentIssueListSeq(_ context.Context) (int64, error) { return r.seq, nil }

func (r *memBoardRepo) ListStatuses(_ context.Context, _ bool) ([]contract.IssueStatus, error) {
	out := make([]contract.IssueStatus, 0, len(r.statuses))
	for k := range r.statuses {
		out = append(out, r.statuses[k])
	}
	return out, nil
}

func (r *memBoardRepo) GetStatus(_ context.Context, key string) (contract.IssueStatus, error) {
	s, ok := r.statuses[key]
	if !ok {
		return contract.IssueStatus{}, contract.ErrInvalidIssueStatus
	}
	return s, nil
}

func (r *memBoardRepo) CreateIssue(_ context.Context, item *contract.Issue) (contract.Issue, error) {
	r.issues[item.ID] = *item
	return *item, nil
}

func (r *memBoardRepo) GetIssue(_ context.Context, issueID string) (contract.Issue, error) {
	item, ok := r.issues[issueID]
	if !ok {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	return item, nil
}

func (r *memBoardRepo) ListIssues(_ context.Context, _ *contract.IssueFilter) ([]contract.Issue, error) {
	out := make([]contract.Issue, 0, len(r.issues))
	for id := range r.issues {
		out = append(out, r.issues[id])
	}
	return out, nil
}

func (r *memBoardRepo) ListIssuesAfterSeq(_ context.Context, afterSeq int64) ([]contract.Issue, error) {
	var out []contract.Issue
	for id := range r.issues {
		if r.issues[id].ListSeq > afterSeq {
			out = append(out, r.issues[id])
		}
	}
	return out, nil
}

func (r *memBoardRepo) ListSubIssues(_ context.Context, parentIssueID string) ([]contract.Issue, error) {
	var out []contract.Issue
	for id := range r.issues {
		if r.issues[id].ParentIssueID == parentIssueID {
			out = append(out, r.issues[id])
		}
	}
	return out, nil
}

func (r *memBoardRepo) ListIssuesByProject(_ context.Context, projectID string) ([]contract.Issue, error) {
	var out []contract.Issue
	for id := range r.issues {
		if r.issues[id].ProjectID == projectID {
			out = append(out, r.issues[id])
		}
	}
	return out, nil
}

func (r *memBoardRepo) MaxIssuePositionInStatus(_ context.Context, status string) (float64, error) {
	maxPos := 0.0
	for id := range r.issues {
		if r.issues[id].Status == status && r.issues[id].Position > maxPos {
			maxPos = r.issues[id].Position
		}
	}
	return maxPos, nil
}

func (r *memBoardRepo) ListIssuePositionsInStatus(_ context.Context, status string) ([]board.PositionRow, error) {
	var out []board.PositionRow
	for id := range r.issues {
		if r.issues[id].Status == status {
			out = append(out, board.PositionRow{ID: id, Position: r.issues[id].Position})
		}
	}
	slices.SortFunc(out, func(a, b board.PositionRow) int {
		if a.Position < b.Position {
			return -1
		}
		if a.Position > b.Position {
			return 1
		}
		return 0
	})
	return out, nil
}

func (r *memBoardRepo) UpdateIssuePosition(_ context.Context, issueID string, position float64) error {
	item := r.issues[issueID]
	item.Position = position
	r.issues[issueID] = item
	return nil
}

func (r *memBoardRepo) UpdateIssue(_ context.Context, item *contract.Issue) (contract.Issue, error) {
	r.issues[item.ID] = *item
	return *item, nil
}

func (r *memBoardRepo) DetachIssueFromProject(_ context.Context, issueID string, listSeq int64, updatedAt time.Time) error {
	item := r.issues[issueID]
	item.ProjectID = ""
	item.ListSeq = listSeq
	item.UpdatedAt = updatedAt
	r.issues[issueID] = item
	return nil
}

func (r *memBoardRepo) DeleteIssue(_ context.Context, issueID string) (bool, error) {
	if _, ok := r.issues[issueID]; !ok {
		return false, nil
	}
	delete(r.issues, issueID)
	return true, nil
}

func (r *memBoardRepo) GetProjectIssueStatsRows(_ context.Context) ([]board.ProjectStatRow, error) {
	return nil, nil
}

func (r *memBoardRepo) ListIssueFiles(_ context.Context, issueID string) ([]contract.FileRef, error) {
	return append([]contract.FileRef(nil), r.issueFiles[issueID]...), nil
}

func (r *memBoardRepo) ListAllIssueFiles(_ context.Context) (map[string][]contract.FileRef, error) {
	return r.issueFiles, nil
}

func (r *memBoardRepo) ReplaceIssueFiles(_ context.Context, issueID string, files []contract.FileRef, _ time.Time) error {
	r.issueFiles[issueID] = append([]contract.FileRef(nil), files...)
	return nil
}

func (r *memBoardRepo) ListLabels(_ context.Context, projectID *string) ([]contract.IssueLabel, error) {
	var out []contract.IssueLabel
	for id := range r.labels {
		lbl := r.labels[id]
		if lbl.ProjectID == "" || (projectID != nil && lbl.ProjectID == *projectID) {
			out = append(out, lbl)
		}
	}
	return out, nil
}

func (r *memBoardRepo) CreateLabel(_ context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	r.labels[item.ID] = *item
	return *item, nil
}

func (r *memBoardRepo) UpdateLabel(_ context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	r.labels[item.ID] = *item
	return *item, nil
}

func (r *memBoardRepo) DeleteLabel(_ context.Context, labelID string) (bool, error) {
	if _, ok := r.labels[labelID]; !ok {
		return false, nil
	}
	delete(r.labels, labelID)
	return true, nil
}

func (r *memBoardRepo) ListIssueLabels(_ context.Context, issueID string) ([]contract.IssueLabel, error) {
	var out []contract.IssueLabel
	for _, lid := range r.issueLabels[issueID] {
		if lbl, ok := r.labels[lid]; ok {
			out = append(out, lbl)
		}
	}
	return out, nil
}

func (r *memBoardRepo) ListAllIssueLabels(ctx context.Context) (map[string][]contract.IssueLabel, error) {
	out := make(map[string][]contract.IssueLabel, len(r.issueLabels))
	for iid := range r.issueLabels {
		lbls, err := r.ListIssueLabels(ctx, iid)
		if err != nil {
			return nil, err
		}
		out[iid] = lbls
	}
	return out, nil
}

func (r *memBoardRepo) GetLabel(_ context.Context, labelID string) (contract.IssueLabel, error) {
	lbl, ok := r.labels[labelID]
	if !ok {
		return contract.IssueLabel{}, contract.ErrIssueLabelNotFound
	}
	return lbl, nil
}

func (r *memBoardRepo) SetIssueLabels(_ context.Context, issueID string, labelIDs []string) error {
	r.issueLabels[issueID] = append([]string(nil), labelIDs...)
	return nil
}

func (r *memBoardRepo) DeleteProjectLabels(_ context.Context, projectID string) error {
	for id := range r.labels {
		if r.labels[id].ProjectID == projectID {
			delete(r.labels, id)
		}
	}
	return nil
}

func (r *memBoardRepo) ListAllCommentIDsByIssue(_ context.Context, _ string) ([]string, error) {
	return nil, nil
}

func (r *memBoardRepo) CreateActivity(_ context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	return *item, nil
}
