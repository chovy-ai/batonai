package workspace

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

type memProjectRepo struct {
	projects map[string]FolderProjectRecord
	perms    map[contract.Provider]contract.PermissionMode
}

func (r *memProjectRepo) InsertFolderProject(_ context.Context, p FolderProjectRecord) error {
	if _, exists := r.projects[p.Path]; !exists {
		r.projects[p.Path] = p
	}
	return nil
}

func (r *memProjectRepo) FolderProjectByPath(_ context.Context, p string) (FolderProjectRecord, error) {
	return r.projects[p], nil
}

func (r *memProjectRepo) ListFolderProjects(context.Context) ([]FolderProjectRecord, error) {
	out := make([]FolderProjectRecord, 0, len(r.projects))
	for _, p := range r.projects {
		out = append(out, p)
	}
	return out, nil
}

func (r *memProjectRepo) ListProviderPermissions(context.Context) ([]contract.ProviderPermission, error) {
	out := make([]contract.ProviderPermission, 0, len(r.perms))
	for k, v := range r.perms {
		out = append(out, contract.ProviderPermission{Provider: k, Mode: v})
	}
	return out, nil
}

func (r *memProjectRepo) SaveProviderPermission(_ context.Context, p contract.Provider, m contract.PermissionMode) error {
	r.perms[p] = m
	return nil
}

type memIcons struct{}

func (memIcons) ResolveIconDataURL(dir string, _ time.Time) string { return "icon:" + dir }

type memPermUpdater struct{ applied int }

func (u *memPermUpdater) ApplyStoredPermission(context.Context, string, contract.Provider, contract.SettingsPatch) error {
	u.applied++
	return nil
}

func TestProjectCatalogAddListAndPermissions(t *testing.T) {
	t.Parallel()
	repo := &memProjectRepo{
		projects: make(map[string]FolderProjectRecord),
		perms:    make(map[contract.Provider]contract.PermissionMode),
	}
	wfs := &memFS{}
	updater := &memPermUpdater{}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	cat := NewProjectCatalog(repo, wfs, memIcons{}, updater, nil, memTx{}, clk, &memIDs{})

	// Adding default workspace returns the unassigned default project without inserting a row.
	def, err := cat.AddFolderProject(t.Context(), "/default-ws")
	if err != nil || !def.Default || len(repo.projects) != 0 {
		t.Fatalf("AddFolderProject default = %+v, %v", def, err)
	}

	// Adding a real folder persists and resolves icon.
	proj, err := cat.AddFolderProject(t.Context(), "/repos/app")
	if err != nil || proj.Title != "app" || proj.IconDataURL != "icon:/repos/app" {
		t.Fatalf("AddFolderProject = %+v, %v", proj, err)
	}
	list, err := cat.ListFolderProjects(t.Context(), def, clk.Now())
	if err != nil || len(list) != 2 {
		t.Fatalf("ListFolderProjects = %+v, %v", list, err)
	}

	// SaveProviderPermission rejects invalid values and updates target conversation when provided.
	if err := cat.SaveProviderPermission(t.Context(), "", contract.ProviderPermission{
		Provider: contract.Provider("invalid"), Mode: contract.PermissionMode("auto"),
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("invalid provider err = %v, want ErrInvalidArgument", err)
	}
	if err := cat.SaveProviderPermission(t.Context(), "c1", contract.ProviderPermission{
		Provider: contract.ProviderCodex, Mode: contract.PermissionMode("auto"),
	}); err != nil {
		t.Fatalf("SaveProviderPermission: %v", err)
	}
	if updater.applied != 1 || repo.perms[contract.ProviderCodex] != contract.PermissionMode("auto") {
		t.Fatalf("applied=%d perms=%+v", updater.applied, repo.perms)
	}
}
