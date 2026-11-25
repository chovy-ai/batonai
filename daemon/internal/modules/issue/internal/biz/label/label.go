// Package label implements business rules for global and project-scoped issue labels.
package label

import (
	"context"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const (
	maxLabelNameLen = 64
	maxLabelDescLen = 500
	defaultColor    = "#64748b"
)

// Tx controls SQLite transaction boundaries.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
}

// Repository persists issue labels.
type Repository interface {
	ListLabels(ctx context.Context, projectID *string) ([]contract.IssueLabel, error)
	GetLabel(ctx context.Context, labelID string) (contract.IssueLabel, error)
	CreateLabel(ctx context.Context, item *contract.IssueLabel) (contract.IssueLabel, error)
	UpdateLabel(ctx context.Context, item *contract.IssueLabel) (contract.IssueLabel, error)
	DeleteLabel(ctx context.Context, labelID string) (bool, error)
}

// ProjectLookup verifies optional project references.
type ProjectLookup interface {
	VerifyProjectExists(ctx context.Context, projectID string) error
}

// Manager manages global and project-scoped issue labels.
type Manager struct {
	repo     Repository
	projects ProjectLookup
	tx       Tx
	clock    clock.Clock
	ids      idgen.Generator
}

// New constructs a label Manager.
func New(repo Repository, projects ProjectLookup, tx Tx, clk clock.Clock, ids idgen.Generator) *Manager {
	return &Manager{repo: repo, projects: projects, tx: tx, clock: clk, ids: ids}
}

// ListLabels returns global labels plus labels scoped to projectID when provided.
func (m *Manager) ListLabels(ctx context.Context, projectID *string) ([]contract.IssueLabel, error) {
	var out []contract.IssueLabel
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		items, err := m.repo.ListLabels(ctx, projectID)
		if err != nil {
			return fmt.Errorf("list labels: %w", err)
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list labels transaction: %w", err)
	}
	return out, nil
}

// CreateLabel validates input and creates a label.
func (m *Manager) CreateLabel(ctx context.Context, input contract.CreateLabelInput) (contract.IssueLabel, error) {
	name := strings.TrimSpace(input.Name)
	if name == "" || utf8.RuneCountInString(name) > maxLabelNameLen {
		return contract.IssueLabel{}, contract.ErrInvalidIssueTitle
	}
	color := strings.TrimSpace(input.Color)
	if color == "" {
		color = defaultColor
	}
	desc := strings.TrimSpace(input.Description)
	if utf8.RuneCountInString(desc) > maxLabelDescLen {
		return contract.IssueLabel{}, contract.ErrInvalidIssueTitle
	}
	projectID := ""
	if input.ProjectID != nil && strings.TrimSpace(*input.ProjectID) != "" {
		projectID = strings.TrimSpace(*input.ProjectID)
		if m.projects != nil {
			if err := m.projects.VerifyProjectExists(ctx, projectID); err != nil {
				return contract.IssueLabel{}, fmt.Errorf("verify label project %s: %w", projectID, err)
			}
		}
	}

	var created contract.IssueLabel
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		id, err := m.ids.New()
		if err != nil {
			return fmt.Errorf("generate label id: %w", err)
		}
		now := m.clock.Now().UTC()
		item := contract.IssueLabel{
			ID:          id.String(),
			ProjectID:   projectID,
			Name:        name,
			Color:       color,
			Description: desc,
			CreatedAt:   now,
			UpdatedAt:   now,
		}
		created, err = m.repo.CreateLabel(ctx, &item)
		if err != nil {
			return fmt.Errorf("create label: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("create label transaction: %w", err)
	}
	return created, nil
}

// UpdateLabel modifies mutable fields on an existing label.
func (m *Manager) UpdateLabel(ctx context.Context, labelID string, patch contract.UpdateLabelPatch) (contract.IssueLabel, error) {
	var updated contract.IssueLabel
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetLabel(ctx, labelID)
		if err != nil {
			return fmt.Errorf("load label %s: %w", labelID, err)
		}
		if err := applyLabelPatch(&current, patch); err != nil {
			return err
		}
		current.UpdatedAt = m.clock.Now().UTC()
		updated, err = m.repo.UpdateLabel(ctx, &current)
		if err != nil {
			return fmt.Errorf("update label %s: %w", labelID, err)
		}
		return nil
	})
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("update label transaction: %w", err)
	}
	return updated, nil
}

func applyLabelPatch(current *contract.IssueLabel, patch contract.UpdateLabelPatch) error {
	if patch.Name != nil {
		name := strings.TrimSpace(*patch.Name)
		if name == "" || utf8.RuneCountInString(name) > maxLabelNameLen {
			return contract.ErrInvalidIssueTitle
		}
		current.Name = name
	}
	if patch.Color != nil {
		if color := strings.TrimSpace(*patch.Color); color != "" {
			current.Color = color
		}
	}
	if patch.Description != nil {
		desc := strings.TrimSpace(*patch.Description)
		if utf8.RuneCountInString(desc) > maxLabelDescLen {
			return contract.ErrInvalidIssueTitle
		}
		current.Description = desc
	}
	return nil
}

// DeleteLabel removes a label and its issue links.
func (m *Manager) DeleteLabel(ctx context.Context, labelID string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		deleted, err := m.repo.DeleteLabel(ctx, labelID)
		if err != nil {
			return fmt.Errorf("delete label %s: %w", labelID, err)
		}
		if !deleted {
			return contract.ErrIssueLabelNotFound
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete label transaction: %w", err)
	}
	return nil
}
