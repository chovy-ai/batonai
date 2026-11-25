package workspace

import (
	"context"
	"fmt"
	"path/filepath"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

// FolderProjectRecord is a persisted folder project row.
type FolderProjectRecord struct {
	ID        string
	Path      string
	Title     string
	CreatedAt int64
}

// ProjectRepo persists folder projects and provider default permission preferences.
type ProjectRepo interface {
	InsertFolderProject(ctx context.Context, project FolderProjectRecord) error
	FolderProjectByPath(ctx context.Context, path string) (FolderProjectRecord, error)
	ListFolderProjects(ctx context.Context) ([]FolderProjectRecord, error)
	ListProviderPermissions(ctx context.Context) ([]contract.ProviderPermission, error)
	SaveProviderPermission(ctx context.Context, provider contract.Provider, mode contract.PermissionMode) error
}

// IconReader resolves bounded base64 data URLs for folder project icons.
type IconReader interface {
	ResolveIconDataURL(projectDir string, now time.Time) string
}

// PermissionUpdater applies a validated permission patch to an idle conversation.
type PermissionUpdater interface {
	ApplyStoredPermission(ctx context.Context, id string, provider contract.Provider, patch contract.SettingsPatch) error
}

// ProjectCatalog manages folder projects and provider permission defaults.
type ProjectCatalog struct {
	repo     ProjectRepo
	fs       FS
	icons    IconReader
	updater  PermissionUpdater
	tx       conversation.Tx
	clock    clock.Clock
	ids      idgen.Generator
	explorer *Explorer
}

var (
	_ contract.WorkspaceService  = (*ProjectCatalog)(nil)
	_ conversation.ProjectReader = (*ProjectCatalog)(nil)
)

// NewProjectCatalog constructs a ProjectCatalog combining folder projects, permissions, and explorer delegation.
func NewProjectCatalog(repo ProjectRepo, wfs FS, icons IconReader, updater PermissionUpdater, explorer *Explorer, tx conversation.Tx, clk clock.Clock, ids idgen.Generator) *ProjectCatalog {
	return &ProjectCatalog{
		repo: repo, fs: wfs, icons: icons, updater: updater, explorer: explorer, tx: tx, clock: clk, ids: ids,
	}
}

// DefaultFolderProject resolves the default unassigned workspace project.
func (c *ProjectCatalog) DefaultFolderProject() (contract.FolderProject, error) {
	resolved, err := c.fs.DefaultWorkspaceDir()
	if err != nil {
		return contract.FolderProject{}, fmt.Errorf("prepare conversation project: %w", err)
	}
	return contract.FolderProject{ID: "unassigned", Path: resolved, Default: true}, nil
}

// ListFolderProjects returns persisted folder projects enriched with icon data URLs plus the default project.
func (c *ProjectCatalog) ListFolderProjects(ctx context.Context, defaultProject contract.FolderProject, now time.Time) ([]contract.FolderProject, error) {
	rows, err := c.repo.ListFolderProjects(ctx)
	if err != nil {
		return nil, fmt.Errorf("list conversation projects: %w", err)
	}
	projects := make([]contract.FolderProject, 0, len(rows)+1)
	for _, row := range rows {
		projects = append(projects, contract.FolderProject{
			ID:          row.ID,
			Path:        row.Path,
			Title:       row.Title,
			IconDataURL: c.icons.ResolveIconDataURL(row.Path, now),
		})
	}
	return append(projects, defaultProject), nil
}

// ListProviderPermissions returns all saved provider permission defaults.
func (c *ProjectCatalog) ListProviderPermissions(ctx context.Context) ([]contract.ProviderPermission, error) {
	prefs, err := c.repo.ListProviderPermissions(ctx)
	if err != nil {
		return nil, fmt.Errorf("read provider permission preferences: %w", err)
	}
	return prefs, nil
}

// AddFolderProject records a real directory and reuses its project on repeated selection.
func (c *ProjectCatalog) AddFolderProject(ctx context.Context, targetPath string) (contract.FolderProject, error) {
	if !filepath.IsAbs(targetPath) {
		return contract.FolderProject{}, errs.ErrInvalidArgument
	}
	resolved, err := c.fs.ResolveProjectDir(targetPath)
	if err != nil {
		return contract.FolderProject{}, fmt.Errorf("resolve project directory: %w", err)
	}
	defaultProject, err := c.DefaultFolderProject()
	if err != nil || resolved == defaultProject.Path {
		return defaultProject, err
	}
	id, err := c.ids.New()
	if err != nil {
		return contract.FolderProject{}, fmt.Errorf("assign folder project ID: %w", err)
	}
	var project contract.FolderProject
	err = c.tx.InTx(ctx, func(ctx context.Context) error {
		if err := c.repo.InsertFolderProject(ctx, FolderProjectRecord{
			ID: id.String(), Path: resolved, Title: filepath.Base(resolved), CreatedAt: c.clock.Now().UnixMilli(),
		}); err != nil {
			return fmt.Errorf("save conversation project: %w", err)
		}
		row, err := c.repo.FolderProjectByPath(ctx, resolved)
		if err != nil {
			return fmt.Errorf("read saved conversation project: %w", err)
		}
		project = contract.FolderProject{
			ID:          row.ID,
			Path:        row.Path,
			Title:       row.Title,
			IconDataURL: c.icons.ResolveIconDataURL(row.Path, c.clock.Now()),
		}
		return nil
	})
	if err != nil {
		return project, fmt.Errorf("register folder project: %w", err)
	}
	return project, nil
}

// SaveProviderPermission changes one provider default and optionally an idle conversation together.
func (c *ProjectCatalog) SaveProviderPermission(ctx context.Context, id string, preference contract.ProviderPermission) error {
	if preference.Provider != contract.ProviderClaude && preference.Provider != contract.ProviderCodex && preference.Provider != contract.ProviderAntigravity {
		return errs.ErrInvalidArgument
	}
	mode := string(preference.Mode)
	patch := contract.SettingsPatch{PermissionMode: &mode}
	if _, err := conversation.MergeSettings(contract.Settings{}, patch); err != nil {
		return fmt.Errorf("validate provider permission: %w", err)
	}
	err := c.tx.InTx(ctx, func(ctx context.Context) error {
		if id != "" {
			if err := c.updater.ApplyStoredPermission(ctx, id, preference.Provider, patch); err != nil {
				return fmt.Errorf("apply stored conversation permission: %w", err)
			}
		}
		if err := c.repo.SaveProviderPermission(ctx, preference.Provider, preference.Mode); err != nil {
			return fmt.Errorf("save provider permission: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("save conversation permission preference: %w", err)
	}
	return nil
}

// ListWorkspaceDirectory delegates directory browsing to Explorer.
func (c *ProjectCatalog) ListWorkspaceDirectory(ctx context.Context, id string, access contract.WorkspaceAccess) (contract.WorkspaceDirectory, error) {
	return c.explorer.ListWorkspaceDirectory(ctx, id, access)
}

// ReadWorkspaceFile delegates file preview reads to Explorer.
func (c *ProjectCatalog) ReadWorkspaceFile(ctx context.Context, id string, access contract.WorkspaceAccess) (contract.WorkspaceFile, error) {
	return c.explorer.ReadWorkspaceFile(ctx, id, access)
}

// LocateWorkspaceResource delegates resource localization to Explorer.
func (c *ProjectCatalog) LocateWorkspaceResource(ctx context.Context, id string, query contract.WorkspaceLookup) (contract.WorkspaceLocation, error) {
	return c.explorer.LocateWorkspaceResource(ctx, id, query)
}

// GrantWorkspacePreview delegates preview grant creation to Explorer.
func (c *ProjectCatalog) GrantWorkspacePreview(ctx context.Context, id, targetPath, kind string) (contract.WorkspaceGrant, error) {
	return c.explorer.GrantWorkspacePreview(ctx, id, targetPath, kind)
}
