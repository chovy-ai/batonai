// Package downstream adapts cross-module contracts consumed by modules/issue.
package downstream

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
)

// ProjectACL adapts contract.ProjectService to issue board, label, and execution ports.
type ProjectACL struct {
	projects contract.ProjectService
}

var (
	_ board.ProjectLookup       = (*ProjectACL)(nil)
	_ label.ProjectLookup       = (*ProjectACL)(nil)
	_ execution.ProjectProvider = (*ProjectACL)(nil)
)

// NewProjectACL constructs a ProjectACL backed by contract.ProjectService.
func NewProjectACL(projects contract.ProjectService) *ProjectACL {
	return &ProjectACL{projects: projects}
}

// VerifyProjectExists verifies that projectID exists and is not archived.
func (a *ProjectACL) VerifyProjectExists(ctx context.Context, projectID string) error {
	if a.projects == nil {
		return contract.ErrProjectNotFound
	}
	item, err := a.projects.GetProject(ctx, projectID)
	if err != nil {
		return fmt.Errorf("lookup project %s: %w", projectID, err)
	}
	if item.ArchivedAt != nil {
		return contract.ErrProjectArchived
	}
	return nil
}

// GetProject loads project metadata and bound local directory resources for execution preparation.
func (a *ProjectACL) GetProject(ctx context.Context, projectID string) (execution.ProjectInfo, error) {
	if a.projects == nil {
		return execution.ProjectInfo{}, contract.ErrProjectNotFound
	}
	item, err := a.projects.GetProject(ctx, projectID)
	if err != nil {
		return execution.ProjectInfo{}, fmt.Errorf("get project %s: %w", projectID, err)
	}
	resources := make([]execution.ProjectResourceInfo, 0, len(item.Resources))
	for i := range item.Resources {
		r := &item.Resources[i]
		resources = append(resources, execution.ProjectResourceInfo{
			Path:          r.Path,
			Label:         r.Label,
			ExecutionMode: string(r.ExecutionMode),
		})
	}
	return execution.ProjectInfo{
		ID:        item.ID,
		Title:     item.Title,
		Resources: resources,
	}, nil
}
