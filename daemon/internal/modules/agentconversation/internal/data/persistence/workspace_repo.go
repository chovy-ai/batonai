package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/workspace"
)

// WorkspaceRepo persists workspace preview grants, folder projects, and provider permission defaults.
type WorkspaceRepo struct {
	store store.Store
}

var (
	_ workspace.GrantRepo   = (*WorkspaceRepo)(nil)
	_ workspace.ProjectRepo = (*WorkspaceRepo)(nil)
)

// NewWorkspaceRepo constructs a WorkspaceRepo backed by storage.
func NewWorkspaceRepo(storage store.Store) *WorkspaceRepo {
	return &WorkspaceRepo{store: storage}
}

// UpsertWorkspaceGrant inserts or refreshes the inode identity of a workspace preview grant.
func (r *WorkspaceRepo) UpsertWorkspaceGrant(ctx context.Context, grant *workspace.GrantRecord) (workspace.GrantRecord, error) {
	row, err := r.q(ctx).UpsertWorkspaceGrant(ctx, UpsertWorkspaceGrantParams{
		GrantID: grant.GrantID, ConversationID: grant.ConversationID,
		RootPath: grant.RootPath, RootIdentity: grant.RootIdentity, FileName: grant.FileName,
	})
	if err != nil {
		return workspace.GrantRecord{}, fmt.Errorf("upsert workspace grant: %w", err)
	}
	return toGrantRecord(&row), nil
}

// WorkspaceGrantByID looks up one preview grant belonging to conversationID.
func (r *WorkspaceRepo) WorkspaceGrantByID(ctx context.Context, conversationID, grantID string) (workspace.GrantRecord, bool, error) {
	row, err := r.q(ctx).WorkspaceGrantByID(ctx, WorkspaceGrantByIDParams{GrantID: grantID, ConversationID: conversationID})
	if errors.Is(err, sql.ErrNoRows) {
		return workspace.GrantRecord{}, false, nil
	}
	if err != nil {
		return workspace.GrantRecord{}, false, fmt.Errorf("get workspace grant: %w", err)
	}
	return toGrantRecord(&row), true, nil
}

// ListWorkspaceGrants returns all preview grants for conversationID ordered by specificity.
func (r *WorkspaceRepo) ListWorkspaceGrants(ctx context.Context, conversationID string) ([]workspace.GrantRecord, error) {
	rows, err := r.q(ctx).ListWorkspaceGrants(ctx, conversationID)
	if err != nil {
		return nil, fmt.Errorf("list workspace grants: %w", err)
	}
	out := make([]workspace.GrantRecord, 0, len(rows))
	for i := range rows {
		out = append(out, toGrantRecord(&rows[i]))
	}
	return out, nil
}

// InsertFolderProject records a folder project if its path is not already present.
func (r *WorkspaceRepo) InsertFolderProject(ctx context.Context, project workspace.FolderProjectRecord) error {
	if err := r.q(ctx).InsertFolderProject(ctx, InsertFolderProjectParams{
		ID: project.ID, Path: project.Path, Title: project.Title, CreatedAt: project.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert folder project: %w", err)
	}
	return nil
}

// FolderProjectByPath reads one folder project by its canonical path.
func (r *WorkspaceRepo) FolderProjectByPath(ctx context.Context, path string) (workspace.FolderProjectRecord, error) {
	row, err := r.q(ctx).FolderProjectByPath(ctx, path)
	if err != nil {
		return workspace.FolderProjectRecord{}, fmt.Errorf("get folder project by path: %w", err)
	}
	return workspace.FolderProjectRecord{ID: row.ID, Path: row.Path, Title: row.Title, CreatedAt: row.CreatedAt}, nil
}

// ListFolderProjects lists all saved folder projects ordered by creation time.
func (r *WorkspaceRepo) ListFolderProjects(ctx context.Context) ([]workspace.FolderProjectRecord, error) {
	rows, err := r.q(ctx).ListFolderProjects(ctx)
	if err != nil {
		return nil, fmt.Errorf("list folder projects: %w", err)
	}
	out := make([]workspace.FolderProjectRecord, 0, len(rows))
	for _, row := range rows {
		out = append(out, workspace.FolderProjectRecord{ID: row.ID, Path: row.Path, Title: row.Title, CreatedAt: row.CreatedAt})
	}
	return out, nil
}

// ListProviderPermissions reads all explicit provider permission defaults.
func (r *WorkspaceRepo) ListProviderPermissions(ctx context.Context) ([]contract.ProviderPermission, error) {
	rows, err := r.q(ctx).ListProviderPermissions(ctx)
	if err != nil {
		return nil, fmt.Errorf("list provider permissions: %w", err)
	}
	out := make([]contract.ProviderPermission, 0, len(rows))
	for _, row := range rows {
		out = append(out, contract.ProviderPermission{
			Provider: contract.Provider(row.Provider),
			Mode:     contract.PermissionMode(row.PermissionMode),
		})
	}
	return out, nil
}

// SaveProviderPermission upserts the default permission mode for provider.
func (r *WorkspaceRepo) SaveProviderPermission(ctx context.Context, provider contract.Provider, mode contract.PermissionMode) error {
	if err := r.q(ctx).SaveProviderPermission(ctx, SaveProviderPermissionParams{
		Provider: string(provider), PermissionMode: string(mode),
	}); err != nil {
		return fmt.Errorf("save provider permission: %w", err)
	}
	return nil
}

func (r *WorkspaceRepo) q(ctx context.Context) *Queries { return New(r.store.DB(ctx)) }

func toGrantRecord(row *WorkspacePreviewGrant) workspace.GrantRecord {
	return workspace.GrantRecord{
		GrantID:        row.GrantID,
		ConversationID: row.ConversationID,
		RootPath:       row.RootPath,
		RootIdentity:   row.RootIdentity,
		FileName:       row.FileName,
	}
}
