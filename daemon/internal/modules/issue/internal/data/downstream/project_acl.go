// Package downstream adapts cross-module contracts consumed by modules/issue.
package downstream

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
	projectcontract "github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
)

// ProjectACL adapts modules/project/contract to issue board, label, and execution ports.
type ProjectACL struct {
	projects projectcontract.Service
}

var (
	_ board.ProjectLookup       = (*ProjectACL)(nil)
	_ label.ProjectLookup       = (*ProjectACL)(nil)
	_ execution.ProjectProvider = (*ProjectACL)(nil)
)

// NewProjectACL constructs a ProjectACL backed by modules/project/contract.Service.
func NewProjectACL(projects projectcontract.Service) *ProjectACL {
	return &ProjectACL{projects: projects}
}

// VerifyProjectExists verifies that projectID exists and is not archived.
func (a *ProjectACL) VerifyProjectExists(ctx context.Context, projectID string) error {
	if a.projects == nil {
		return projectcontract.ErrProjectNotFound
	}
	item, err := a.projects.GetProject(ctx, projectID)
	if err != nil {
		return fmt.Errorf("lookup project %s: %w", projectID, err)
	}
	if item.ArchivedAt != nil {
		return projectcontract.ErrProjectArchived
	}
	return nil
}

// GetProject loads project metadata and bound local directory resources for execution preparation.
func (a *ProjectACL) GetProject(ctx context.Context, projectID string) (execution.ProjectInfo, error) {
	if a.projects == nil {
		return execution.ProjectInfo{}, projectcontract.ErrProjectNotFound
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
