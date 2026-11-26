package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/project"
)

// ProjectRepo implements bizproject.Repository over SQLite.
type ProjectRepo struct {
	store store.Store
}

var _ bizproject.Repository = (*ProjectRepo)(nil)

// NewProjectRepo constructs a SQLite-backed project repository.
func NewProjectRepo(storage store.Store) *ProjectRepo {
	return &ProjectRepo{store: storage}
}

// NextListSeq increments and returns the global project list sequence number.
func (r *ProjectRepo) NextListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).NextProjectListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("increment project list seq: %w", err)
	}
	return seq, nil
}

// CurrentListSeq returns the current global project list sequence number.
func (r *ProjectRepo) CurrentListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).CurrentProjectListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("read current project list seq: %w", err)
	}
	return seq, nil
}

// CreateProject inserts a new project row.
func (r *ProjectRepo) CreateProject(ctx context.Context, item *contract.Project) (contract.Project, error) {
	row, err := r.queries(ctx).CreateProject(ctx, CreateProjectParams{
		ID:          item.ID,
		Title:       item.Title,
		Description: item.Description,
		Icon:        item.Icon,
		Status:      string(item.Status),
		Priority:    string(item.Priority),
		LeadKind:    nullString(string(item.LeadKind)),
		LeadID:      nullString(item.LeadID),
		StartAt:     nullTime(item.StartAt),
		DueAt:       nullTime(item.DueAt),
		ListSeq:     item.ListSeq,
		CreatedAt:   item.CreatedAt.UTC().UnixMilli(),
		UpdatedAt:   item.UpdatedAt.UTC().UnixMilli(),
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("create project row: %w", err)
	}
	return projectFromRow(&row), nil
}

// GetProject loads a single project row by ID.
func (r *ProjectRepo) GetProject(ctx context.Context, projectID string) (contract.Project, error) {
	row, err := r.queries(ctx).GetProject(ctx, projectID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	if err != nil {
		return contract.Project{}, fmt.Errorf("get project row %s: %w", projectID, err)
	}
	return projectFromRow(&row), nil
}

// ListProjects returns all active projects or all projects including archived ones.
func (r *ProjectRepo) ListProjects(ctx context.Context, includeArchived bool) ([]contract.Project, error) {
	rows, err := r.queries(ctx).ListProjects(ctx, boolInt(includeArchived))
	if err != nil {
		return nil, fmt.Errorf("list project rows: %w", err)
	}
	return projectsFromRows(rows), nil
}

// ListProjectsAfterSeq returns projects modified after afterSeq.
func (r *ProjectRepo) ListProjectsAfterSeq(ctx context.Context, afterSeq int64) ([]contract.Project, error) {
	rows, err := r.queries(ctx).ListProjectsAfterSeq(ctx, afterSeq)
	if err != nil {
		return nil, fmt.Errorf("list project rows after seq %d: %w", afterSeq, err)
	}
	return projectsFromRows(rows), nil
}

// UpdateProject persists updated fields for a project row.
func (r *ProjectRepo) UpdateProject(ctx context.Context, item *contract.Project) (contract.Project, error) {
	row, err := r.queries(ctx).UpdateProject(ctx, UpdateProjectParams{
		Title:       item.Title,
		Description: item.Description,
		Icon:        item.Icon,
		Status:      string(item.Status),
		Priority:    string(item.Priority),
		LeadKind:    nullString(string(item.LeadKind)),
		LeadID:      nullString(item.LeadID),
		StartAt:     nullTime(item.StartAt),
		DueAt:       nullTime(item.DueAt),
		ListSeq:     item.ListSeq,
		UpdatedAt:   item.UpdatedAt.UTC().UnixMilli(),
		ID:          item.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	if err != nil {
		return contract.Project{}, fmt.Errorf("update project row %s: %w", item.ID, err)
	}
	return projectFromRow(&row), nil
}

// ArchiveProject sets archived_at on a project row.
func (r *ProjectRepo) ArchiveProject(ctx context.Context, projectID string, archivedAt time.Time, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	row, err := r.queries(ctx).ArchiveProject(ctx, ArchiveProjectParams{
		ArchivedAt: sql.NullInt64{Int64: archivedAt.UTC().UnixMilli(), Valid: true},
		ListSeq:    listSeq,
		UpdatedAt:  updatedAt.UTC().UnixMilli(),
		ID:         projectID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	if err != nil {
		return contract.Project{}, fmt.Errorf("archive project row %s: %w", projectID, err)
	}
	return projectFromRow(&row), nil
}

// RestoreProject clears archived_at on a project row.
func (r *ProjectRepo) RestoreProject(ctx context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	row, err := r.queries(ctx).RestoreProject(ctx, RestoreProjectParams{
		ListSeq:   listSeq,
		UpdatedAt: updatedAt.UTC().UnixMilli(),
		ID:        projectID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	if err != nil {
		return contract.Project{}, fmt.Errorf("restore project row %s: %w", projectID, err)
	}
	return projectFromRow(&row), nil
}

// DeleteProject deletes a project row and reports whether a row was removed.
func (r *ProjectRepo) DeleteProject(ctx context.Context, projectID string) (bool, error) {
	n, err := r.queries(ctx).DeleteProject(ctx, projectID)
	if err != nil {
		return false, fmt.Errorf("delete project row %s: %w", projectID, err)
	}
	return n > 0, nil
}

// TouchProjectListSeq bumps list_seq and updated_at on a project row.
func (r *ProjectRepo) TouchProjectListSeq(ctx context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error) {
	row, err := r.queries(ctx).TouchProjectListSeq(ctx, TouchProjectListSeqParams{
		ListSeq:   listSeq,
		UpdatedAt: updatedAt.UTC().UnixMilli(),
		ID:        projectID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Project{}, contract.ErrProjectNotFound
	}
	if err != nil {
		return contract.Project{}, fmt.Errorf("touch project list seq %s: %w", projectID, err)
	}
	return projectFromRow(&row), nil
}

// ListResources returns resources bound to one project.
func (r *ProjectRepo) ListResources(ctx context.Context, projectID string) ([]contract.ProjectResource, error) {
	rows, err := r.queries(ctx).ListProjectResources(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("list resources for project %s: %w", projectID, err)
	}
	out := make([]contract.ProjectResource, 0, len(rows))
	for i := range rows {
		out = append(out, resourceFromRow(&rows[i]))
	}
	return out, nil
}

// ListAllResources returns all project resources grouped by project_id.
func (r *ProjectRepo) ListAllResources(ctx context.Context) (map[string][]contract.ProjectResource, error) {
	rows, err := r.queries(ctx).ListAllProjectResources(ctx)
	if err != nil {
		return nil, fmt.Errorf("list all project resources: %w", err)
	}
	grouped := make(map[string][]contract.ProjectResource)
	for i := range rows {
		res := resourceFromRow(&rows[i])
		grouped[res.ProjectID] = append(grouped[res.ProjectID], res)
	}
	return grouped, nil
}

// GetResource loads one resource bound to a project.
func (r *ProjectRepo) GetResource(ctx context.Context, projectID, resourceID string) (contract.ProjectResource, error) {
	row, err := r.queries(ctx).GetProjectResource(ctx, GetProjectResourceParams{
		ID:        resourceID,
		ProjectID: projectID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.ProjectResource{}, contract.ErrProjectResourceNotFound
	}
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("get resource %s: %w", resourceID, err)
	}
	return resourceFromRow(&row), nil
}

// MaxResourcePosition returns the highest resource position in a project (-1 when empty).
func (r *ProjectRepo) MaxResourcePosition(ctx context.Context, projectID string) (int, error) {
	raw, err := r.queries(ctx).MaxProjectResourcePosition(ctx, projectID)
	if err != nil {
		return 0, fmt.Errorf("max resource position for project %s: %w", projectID, err)
	}
	switch v := raw.(type) {
	case int64:
		return int(v), nil
	case int:
		return v, nil
	default:
		return -1, nil
	}
}

// CreateResource inserts a resource binding and rejects duplicate paths per project.
func (r *ProjectRepo) CreateResource(ctx context.Context, item *contract.ProjectResource) (contract.ProjectResource, error) {
	row, err := r.queries(ctx).CreateProjectResource(ctx, CreateProjectResourceParams{
		ID:            item.ID,
		ProjectID:     item.ProjectID,
		Kind:          string(item.Kind),
		Path:          item.Path,
		Label:         item.Label,
		ExecutionMode: string(item.ExecutionMode),
		Position:      int64(item.Position),
		CreatedAt:     item.CreatedAt.UTC().UnixMilli(),
		UpdatedAt:     item.UpdatedAt.UTC().UnixMilli(),
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.ProjectResource{}, contract.ErrProjectResourcePathUsed
	}
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("create project resource: %w", err)
	}
	return resourceFromRow(&row), nil
}

// UpdateResource updates mutable fields on a project resource.
func (r *ProjectRepo) UpdateResource(ctx context.Context, item *contract.ProjectResource) (contract.ProjectResource, error) {
	row, err := r.queries(ctx).UpdateProjectResource(ctx, UpdateProjectResourceParams{
		Label:         item.Label,
		ExecutionMode: string(item.ExecutionMode),
		Position:      int64(item.Position),
		UpdatedAt:     item.UpdatedAt.UTC().UnixMilli(),
		ID:            item.ID,
		ProjectID:     item.ProjectID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.ProjectResource{}, contract.ErrProjectResourceNotFound
	}
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("update project resource %s: %w", item.ID, err)
	}
	return resourceFromRow(&row), nil
}

// DeleteResource deletes a resource binding and reports whether a row was removed.
func (r *ProjectRepo) DeleteResource(ctx context.Context, projectID, resourceID string) (bool, error) {
	n, err := r.queries(ctx).DeleteProjectResource(ctx, DeleteProjectResourceParams{
		ID:        resourceID,
		ProjectID: projectID,
	})
	if err != nil {
		return false, fmt.Errorf("delete project resource %s: %w", resourceID, err)
	}
	return n > 0, nil
}

func (r *ProjectRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func projectsFromRows(rows []Project) []contract.Project {
	out := make([]contract.Project, 0, len(rows))
	for i := range rows {
		out = append(out, projectFromRow(&rows[i]))
	}
	return out
}

func projectFromRow(row *Project) contract.Project {
	return contract.Project{
		ID:          row.ID,
		Title:       row.Title,
		Description: row.Description,
		Icon:        row.Icon,
		Status:      contract.ProjectStatus(row.Status),
		Priority:    contract.Priority(row.Priority),
		LeadKind:    contract.ProjectLeadKind(row.LeadKind.String),
		LeadID:      row.LeadID.String,
		StartAt:     timePtr(row.StartAt),
		DueAt:       timePtr(row.DueAt),
		ArchivedAt:  timePtr(row.ArchivedAt),
		ListSeq:     row.ListSeq,
		CreatedAt:   instant(row.CreatedAt),
		UpdatedAt:   instant(row.UpdatedAt),
	}
}

func resourceFromRow(row *ProjectResource) contract.ProjectResource {
	return contract.ProjectResource{
		ID:            row.ID,
		ProjectID:     row.ProjectID,
		Kind:          contract.ProjectResourceKind(row.Kind),
		Path:          row.Path,
		Label:         row.Label,
		ExecutionMode: contract.ProjectExecutionMode(row.ExecutionMode),
		Position:      int(row.Position),
		CreatedAt:     instant(row.CreatedAt),
		UpdatedAt:     instant(row.UpdatedAt),
	}
}
