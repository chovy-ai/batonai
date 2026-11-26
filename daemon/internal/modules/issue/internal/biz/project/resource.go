package project

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

// ProbeDirectory checks whether a local directory exists and supports Git worktree isolation.
func (m *Manager) ProbeDirectory(ctx context.Context, path string) (contract.DirectoryProbe, error) {
	probe, err := m.prober.ProbeDirectory(ctx, path)
	if err != nil {
		return contract.DirectoryProbe{}, fmt.Errorf("probe project directory: %w", err)
	}
	return probe, nil
}

// AddResource validates and binds a local directory resource to a project.
func (m *Manager) AddResource(ctx context.Context, projectID string, input contract.ProjectResourceInput) (contract.ProjectResource, error) {
	kind := input.Kind
	if kind == "" {
		kind = contract.ProjectResourceKindLocalDirectory
	}
	if kind != contract.ProjectResourceKindLocalDirectory {
		return contract.ProjectResource{}, contract.ErrInvalidProjectExecutionMode
	}
	label := strings.TrimSpace(input.Label)
	if utf8.RuneCountInString(label) > maxLabelLen {
		return contract.ProjectResource{}, contract.ErrInvalidProjectTitle
	}
	probe, err := m.prober.ProbeDirectory(ctx, input.Path)
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("probe directory for project %s: %w", projectID, err)
	}
	mode, err := resolveExecutionMode(input.ExecutionMode, probe)
	if err != nil {
		return contract.ProjectResource{}, err
	}

	var created contract.ProjectResource
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		proj, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if proj.ArchivedAt != nil {
			return contract.ErrProjectArchived
		}
		maxPos, err := m.repo.MaxResourcePosition(ctx, projectID)
		if err != nil {
			return fmt.Errorf("max resource position for project %s: %w", projectID, err)
		}
		id, err := m.ids.New()
		if err != nil {
			return fmt.Errorf("generate project resource id: %w", err)
		}
		now := m.clock.Now().UTC()
		item := contract.ProjectResource{
			ID:            id.String(),
			ProjectID:     projectID,
			Kind:          kind,
			Path:          probe.Path,
			Label:         label,
			ExecutionMode: mode,
			Position:      maxPos + 1,
			CreatedAt:     now,
			UpdatedAt:     now,
		}
		created, err = m.repo.CreateResource(ctx, &item)
		if err != nil {
			return fmt.Errorf("insert project resource: %w", err)
		}
		return m.touchAndPublishProject(ctx, projectID, now)
	})
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("add project resource transaction: %w", err)
	}
	return created, nil
}

// UpdateResource updates label, execution mode, or position of an existing resource.
func (m *Manager) UpdateResource(ctx context.Context, projectID, resourceID string, patch contract.ProjectResourcePatch) (contract.ProjectResource, error) {
	if patch.Label != nil && utf8.RuneCountInString(strings.TrimSpace(*patch.Label)) > maxLabelLen {
		return contract.ProjectResource{}, contract.ErrInvalidProjectTitle
	}
	if patch.ExecutionMode != nil && !validExecutionMode(*patch.ExecutionMode) {
		return contract.ProjectResource{}, contract.ErrInvalidProjectExecutionMode
	}
	if patch.ExecutionMode != nil && *patch.ExecutionMode == contract.ProjectExecutionModeWorktree {
		if err := m.ensureResourceSupportsWorktree(ctx, projectID, resourceID); err != nil {
			return contract.ProjectResource{}, err
		}
	}

	var updated contract.ProjectResource
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		proj, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if proj.ArchivedAt != nil {
			return contract.ErrProjectArchived
		}
		current, err := m.repo.GetResource(ctx, projectID, resourceID)
		if err != nil {
			return fmt.Errorf("load resource %s: %w", resourceID, err)
		}
		applyResourcePatch(&current, patch, m.clock.Now().UTC())
		updated, err = m.repo.UpdateResource(ctx, &current)
		if err != nil {
			return fmt.Errorf("update resource %s: %w", resourceID, err)
		}
		return m.touchAndPublishProject(ctx, projectID, current.UpdatedAt)
	})
	if err != nil {
		return contract.ProjectResource{}, fmt.Errorf("update project resource transaction: %w", err)
	}
	return updated, nil
}

// DeleteResource removes a resource binding from a project.
func (m *Manager) DeleteResource(ctx context.Context, projectID, resourceID string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		proj, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if proj.ArchivedAt != nil {
			return contract.ErrProjectArchived
		}
		deleted, err := m.repo.DeleteResource(ctx, projectID, resourceID)
		if err != nil {
			return fmt.Errorf("delete resource %s: %w", resourceID, err)
		}
		if !deleted {
			return contract.ErrProjectResourceNotFound
		}
		return m.touchAndPublishProject(ctx, projectID, m.clock.Now().UTC())
	})
	if err != nil {
		return fmt.Errorf("delete project resource transaction: %w", err)
	}
	return nil
}

func (m *Manager) ensureResourceSupportsWorktree(ctx context.Context, projectID, resourceID string) error {
	var existingPath string
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		res, err := m.repo.GetResource(ctx, projectID, resourceID)
		if err != nil {
			return fmt.Errorf("read resource %s: %w", resourceID, err)
		}
		existingPath = res.Path
		return nil
	})
	if err != nil {
		return fmt.Errorf("read resource before probe: %w", err)
	}
	probe, err := m.prober.ProbeDirectory(ctx, existingPath)
	if err != nil {
		return fmt.Errorf("probe resource %s: %w", resourceID, err)
	}
	if !probe.SupportsWorktree {
		return contract.ErrWorktreeRequiresGit
	}
	return nil
}

func applyResourcePatch(current *contract.ProjectResource, patch contract.ProjectResourcePatch, now time.Time) {
	if patch.Label != nil {
		current.Label = strings.TrimSpace(*patch.Label)
	}
	if patch.ExecutionMode != nil {
		current.ExecutionMode = *patch.ExecutionMode
	}
	if patch.Position != nil {
		current.Position = *patch.Position
	}
	current.UpdatedAt = now
}

func (m *Manager) touchAndPublishProject(ctx context.Context, projectID string, now time.Time) error {
	seq, err := m.repo.NextListSeq(ctx)
	if err != nil {
		return fmt.Errorf("next project list seq: %w", err)
	}
	proj, err := m.repo.TouchProjectListSeq(ctx, projectID, seq, now)
	if err != nil {
		return fmt.Errorf("touch project %s list seq: %w", projectID, err)
	}
	resources, err := m.repo.ListResources(ctx, projectID)
	if err != nil {
		return fmt.Errorf("list project resources %s: %w", projectID, err)
	}
	proj.Resources = resources
	published := proj
	m.tx.AfterCommit(ctx, func(ctx context.Context) {
		m.publisher.PublishProjectUpdated(ctx, published.ListSeq, &published)
	})
	return nil
}

func resolveExecutionMode(requested *contract.ProjectExecutionMode, probe contract.DirectoryProbe) (contract.ProjectExecutionMode, error) {
	if requested == nil {
		if probe.SupportsWorktree {
			return contract.ProjectExecutionModeWorktree, nil
		}
		return contract.ProjectExecutionModeInPlace, nil
	}
	if !validExecutionMode(*requested) {
		return "", contract.ErrInvalidProjectExecutionMode
	}
	if *requested == contract.ProjectExecutionModeWorktree && !probe.SupportsWorktree {
		return "", contract.ErrWorktreeRequiresGit
	}
	return *requested, nil
}

func validExecutionMode(mode contract.ProjectExecutionMode) bool {
	return mode == contract.ProjectExecutionModeWorktree || mode == contract.ProjectExecutionModeInPlace
}
