package project_test

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/project"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type fakeIDs struct{ n byte }

func (g *fakeIDs) New() (uuid.UUID, error) {
	g.n++
	var id uuid.UUID
	id[15] = g.n
	return id, nil
}

type fakeTx struct {
	after []func(context.Context)
}

func (t *fakeTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.after = nil
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	callbacks := slices.Clone(t.after)
	t.after = nil
	for _, cb := range callbacks {
		cb(ctx)
	}
	return nil
}

func (t *fakeTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

func (t *fakeTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type memRepo struct {
	seq       int64
	projects  map[string]contract.Project
	resources map[string][]contract.ProjectResource
}

func newMemRepo() *memRepo {
	return &memRepo{
		projects:  make(map[string]contract.Project),
		resources: make(map[string][]contract.ProjectResource),
	}
}

func (r *memRepo) NextListSeq(context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *memRepo) CurrentListSeq(context.Context) (int64, error) {
	return r.seq, nil
}

func (r *memRepo) CreateProject(_ context.Context, item *contract.Project) (contract.Project, error) {
	r.projects[item.ID] = *item
	return *item, nil
}

func (r *memRepo) GetProject(_ context.Context, projectID string) (contract.Project, error) {
	item, ok := r.projects[projectID]
	if !ok {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	return item, nil
}

func (r *memRepo) ListProjects(_ context.Context, includeArchived bool) ([]contract.Project, error) {
	var out []contract.Project
	for id := range r.projects {
		item := r.projects[id]
		if !includeArchived && item.ArchivedAt != nil {
			continue
		}
		out = append(out, item)
	}
	return out, nil
}

func (r *memRepo) ListProjectsAfterSeq(_ context.Context, afterSeq int64) ([]contract.Project, error) {
	var out []contract.Project
	for id := range r.projects {
		item := r.projects[id]
		if item.ListSeq > afterSeq {
			out = append(out, item)
		}
	}
	return out, nil
}

func (r *memRepo) UpdateProject(_ context.Context, item *contract.Project) (contract.Project, error) {
	if _, ok := r.projects[item.ID]; !ok {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	r.projects[item.ID] = *item
	return *item, nil
}

func (r *memRepo) ArchiveProject(_ context.Context, projectID string, archivedAt time.Time, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	item, ok := r.projects[projectID]
	if !ok {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	item.ArchivedAt = &archivedAt
	item.ListSeq = listSeq
	item.UpdatedAt = updatedAt
	r.projects[projectID] = item
	return item, nil
}

func (r *memRepo) RestoreProject(_ context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	item, ok := r.projects[projectID]
	if !ok {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	item.ArchivedAt = nil
	item.ListSeq = listSeq
	item.UpdatedAt = updatedAt
	r.projects[projectID] = item
	return item, nil
}

func (r *memRepo) DeleteProject(_ context.Context, projectID string) (bool, error) {
	if _, ok := r.projects[projectID]; !ok {
		return false, nil
	}
	delete(r.projects, projectID)
	delete(r.resources, projectID)
	return true, nil
}

func (r *memRepo) TouchProjectListSeq(_ context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	item, ok := r.projects[projectID]
	if !ok {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	item.ListSeq = listSeq
	item.UpdatedAt = updatedAt
	r.projects[projectID] = item
	return item, nil
}

func (r *memRepo) ListResources(_ context.Context, projectID string) ([]contract.ProjectResource, error) {
	return slices.Clone(r.resources[projectID]), nil
}

func (r *memRepo) ListAllResources(context.Context) (map[string][]contract.ProjectResource, error) {
	out := make(map[string][]contract.ProjectResource, len(r.resources))
	for k, v := range r.resources {
		out[k] = slices.Clone(v)
	}
	return out, nil
}

func (r *memRepo) GetResource(_ context.Context, projectID, resourceID string) (contract.ProjectResource, error) {
	list := r.resources[projectID]
	for i := range list {
		if list[i].ID == resourceID {
			return list[i], nil
		}
	}
	return contract.ProjectResource{}, contract.ErrProjectResourceNotFound
}

func (r *memRepo) MaxResourcePosition(_ context.Context, projectID string) (int, error) {
	maxPos := -1
	list := r.resources[projectID]
	for i := range list {
		if list[i].Position > maxPos {
			maxPos = list[i].Position
		}
	}
	return maxPos, nil
}

func (r *memRepo) CreateResource(_ context.Context, item *contract.ProjectResource) (contract.ProjectResource, error) {
	list := r.resources[item.ProjectID]
	for i := range list {
		if list[i].Path == item.Path {
			return contract.ProjectResource{}, contract.ErrProjectResourcePathUsed
		}
	}
	r.resources[item.ProjectID] = append(list, *item)
	return *item, nil
}

func (r *memRepo) UpdateResource(_ context.Context, item *contract.ProjectResource) (contract.ProjectResource, error) {
	list := r.resources[item.ProjectID]
	for i := range list {
		if list[i].ID == item.ID {
			list[i] = *item
			r.resources[item.ProjectID] = list
			return *item, nil
		}
	}
	return contract.ProjectResource{}, contract.ErrProjectResourceNotFound
}

func (r *memRepo) DeleteResource(_ context.Context, projectID, resourceID string) (bool, error) {
	list := r.resources[projectID]
	for i := range list {
		if list[i].ID == resourceID {
			r.resources[projectID] = append(list[:i], list[i+1:]...)
			return true, nil
		}
	}
	return false, nil
}

type fakeAgents struct{ active map[string]bool }

func (a *fakeAgents) VerifyActiveLeadAgent(_ context.Context, agentID string) error {
	if !a.active[agentID] {
		return contract.ErrProjectLeadUnavailable
	}
	return nil
}

type fakeProber struct {
	probes map[string]contract.DirectoryProbe
}

func (p *fakeProber) ProbeDirectory(_ context.Context, rawPath string) (contract.DirectoryProbe, error) {
	probe, ok := p.probes[rawPath]
	if !ok {
		return contract.DirectoryProbe{}, contract.ErrInvalidProjectResourcePath
	}
	return probe, nil
}

type fakePublisher struct {
	updated []contract.Project
	deleted []string
}

func (p *fakePublisher) PublishProjectUpdated(_ context.Context, _ int64, item *contract.Project) {
	p.updated = append(p.updated, *item)
}

func (p *fakePublisher) PublishProjectDeleted(_ context.Context, projectID string, _ int64) {
	p.deleted = append(p.deleted, projectID)
}

func TestProjectLifecycleAndResources(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	repo := newMemRepo()
	agents := &fakeAgents{active: map[string]bool{"agent-1": true}}
	prober := &fakeProber{probes: map[string]contract.DirectoryProbe{
		"/repo/git": {
			Path:                     "/repo/git",
			IsGitRepo:                true,
			GitRoot:                  "/repo/git",
			HasHead:                  true,
			SupportsWorktree:         true,
			RecommendedExecutionMode: contract.ProjectExecutionModeWorktree,
		},
		"/repo/plain": {
			Path:                     "/repo/plain",
			IsGitRepo:                false,
			SupportsWorktree:         false,
			RecommendedExecutionMode: contract.ProjectExecutionModeInPlace,
		},
	}}
	pub := &fakePublisher{}
	mgr := bizproject.New(repo, agents, prober, pub, &fakeTx{}, clock.NewManual(time.Unix(1700000000, 0).UTC()), &fakeIDs{})

	leadKind := contract.ProjectLeadKindAgent
	leadID := "agent-1"
	proj, err := mgr.CreateProject(ctx, &contract.CreateProjectInput{
		Title:    "Baton Core",
		LeadKind: &leadKind,
		LeadID:   &leadID,
	})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	if proj.Status != contract.ProjectStatusActive || proj.Priority != contract.PriorityNone {
		t.Fatalf("unexpected defaults: %+v", proj)
	}

	// Git directory defaults to worktree mode.
	gitRes, err := mgr.AddResource(ctx, proj.ID, contract.ProjectResourceInput{Path: "/repo/git", Label: "Main"})
	if err != nil {
		t.Fatalf("AddResource git: %v", err)
	}
	if gitRes.ExecutionMode != contract.ProjectExecutionModeWorktree {
		t.Fatalf("expected worktree default, got %q", gitRes.ExecutionMode)
	}

	// Non-Git directory rejects explicit worktree mode (Fail-Closed).
	wtMode := contract.ProjectExecutionModeWorktree
	if _, err := mgr.AddResource(ctx, proj.ID, contract.ProjectResourceInput{
		Path:          "/repo/plain",
		ExecutionMode: &wtMode,
	}); !errors.Is(err, contract.ErrWorktreeRequiresGit) {
		t.Fatalf("expected ErrWorktreeRequiresGit, got %v", err)
	}

	// Non-Git directory defaults to in_place mode.
	plainRes, err := mgr.AddResource(ctx, proj.ID, contract.ProjectResourceInput{Path: "/repo/plain"})
	if err != nil {
		t.Fatalf("AddResource plain: %v", err)
	}
	if plainRes.ExecutionMode != contract.ProjectExecutionModeInPlace {
		t.Fatalf("expected in_place default, got %q", plainRes.ExecutionMode)
	}

	// Switching plain resource to worktree must fail closed.
	if _, err := mgr.UpdateResource(ctx, proj.ID, plainRes.ID, contract.ProjectResourcePatch{ExecutionMode: &wtMode}); !errors.Is(err, contract.ErrWorktreeRequiresGit) {
		t.Fatalf("expected ErrWorktreeRequiresGit on update, got %v", err)
	}

	// Delete hook runs inside DeleteProject.
	var hookedID string
	mgr.OnProjectDelete(func(_ context.Context, projectID string) error {
		hookedID = projectID
		return nil
	})
	if err := mgr.DeleteProject(ctx, proj.ID); err != nil {
		t.Fatalf("DeleteProject: %v", err)
	}
	if hookedID != proj.ID {
		t.Fatalf("expected delete hook for %s, got %q", proj.ID, hookedID)
	}
	if len(pub.deleted) != 1 || pub.deleted[0] != proj.ID {
		t.Fatalf("expected published deletion for %s, got %v", proj.ID, pub.deleted)
	}
}
