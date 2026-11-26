// Package project implements business rules for task-board projects and their local directory resources.
package project

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const (
	maxTitleLen       = 120
	maxDescriptionLen = 10000
	maxIconLen        = 64
	maxLabelLen       = 120
)

// Tx controls SQLite transaction boundaries and post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// Repository persists projects, resources, and list sequence counters.
type Repository interface {
	NextListSeq(ctx context.Context) (int64, error)
	CurrentListSeq(ctx context.Context) (int64, error)
	CreateProject(ctx context.Context, item *contract.Project) (contract.Project, error)
	GetProject(ctx context.Context, projectID string) (contract.Project, error)
	ListProjects(ctx context.Context, includeArchived bool) ([]contract.Project, error)
	ListProjectsAfterSeq(ctx context.Context, afterSeq int64) ([]contract.Project, error)
	UpdateProject(ctx context.Context, item *contract.Project) (contract.Project, error)
	ArchiveProject(ctx context.Context, projectID string, archivedAt time.Time, listSeq int64, updatedAt time.Time) (contract.Project, error)
	RestoreProject(ctx context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error)
	DeleteProject(ctx context.Context, projectID string) (bool, error)
	TouchProjectListSeq(ctx context.Context, projectID string, listSeq int64, updatedAt time.Time) (contract.Project, error)
	ListResources(ctx context.Context, projectID string) ([]contract.ProjectResource, error)
	ListAllResources(ctx context.Context) (map[string][]contract.ProjectResource, error)
	GetResource(ctx context.Context, projectID, resourceID string) (contract.ProjectResource, error)
	MaxResourcePosition(ctx context.Context, projectID string) (int, error)
	CreateResource(ctx context.Context, item *contract.ProjectResource) (contract.ProjectResource, error)
	UpdateResource(ctx context.Context, item *contract.ProjectResource) (contract.ProjectResource, error)
	DeleteResource(ctx context.Context, projectID, resourceID string) (bool, error)
}

// AgentLookup validates agent lead references without importing modules/agent into biz.
type AgentLookup interface {
	VerifyActiveLeadAgent(ctx context.Context, agentID string) error
}

// DirectoryProber validates local directory paths and probes Git worktree readiness outside write transactions.
type DirectoryProber interface {
	ProbeDirectory(ctx context.Context, rawPath string) (contract.DirectoryProbe, error)
}

// EventPublisher emits post-commit project notifications.
type EventPublisher interface {
	PublishProjectUpdated(ctx context.Context, listSeq int64, item *contract.Project)
	PublishProjectDeleted(ctx context.Context, projectID string, listSeq int64)
}

// Manager implements contract.ProjectService for projects and project resources.
type Manager struct {
	repo      Repository
	agents    AgentLookup
	prober    DirectoryProber
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator

	hookMu      sync.RWMutex
	deleteHooks []contract.ProjectDeleteHook
}

var _ contract.ProjectService = (*Manager)(nil)

// New constructs a project Manager.
func New(
	repo Repository,
	agents AgentLookup,
	prober DirectoryProber,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
) *Manager {
	return &Manager{
		repo:      repo,
		agents:    agents,
		prober:    prober,
		publisher: publisher,
		tx:        tx,
		clock:     clk,
		ids:       ids,
	}
}

// OnProjectDelete registers a transactional callback invoked before a project row is deleted.
func (m *Manager) OnProjectDelete(hook contract.ProjectDeleteHook) {
	if hook == nil {
		return
	}
	m.hookMu.Lock()
	m.deleteHooks = append(m.deleteHooks, hook)
	m.hookMu.Unlock()
}

// ListProjects returns a full snapshot or incremental delta after afterListSeq.
func (m *Manager) ListProjects(ctx context.Context, includeArchived bool, afterListSeq int64) (contract.ProjectList, error) {
	var out contract.ProjectList
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		seq, err := m.repo.CurrentListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read project list seq: %w", err)
		}
		var projects []contract.Project
		if afterListSeq > 0 {
			projects, err = m.repo.ListProjectsAfterSeq(ctx, afterListSeq)
		} else {
			projects, err = m.repo.ListProjects(ctx, includeArchived)
		}
		if err != nil {
			return fmt.Errorf("list projects: %w", err)
		}
		byProject, err := m.repo.ListAllResources(ctx)
		if err != nil {
			return fmt.Errorf("list project resources: %w", err)
		}
		for i := range projects {
			projects[i].Resources = byProject[projects[i].ID]
		}
		out = contract.ProjectList{ListSeq: seq, Projects: projects}
		return nil
	})
	if err != nil {
		return contract.ProjectList{}, fmt.Errorf("list projects transaction: %w", err)
	}
	return out, nil
}

// GetProject returns a single project with its resources.
func (m *Manager) GetProject(ctx context.Context, projectID string) (contract.Project, error) {
	var out contract.Project
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		item, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("get project: %w", err)
		}
		resources, err := m.repo.ListResources(ctx, projectID)
		if err != nil {
			return fmt.Errorf("list resources for project %s: %w", projectID, err)
		}
		item.Resources = resources
		out = item
		return nil
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("get project transaction: %w", err)
	}
	return out, nil
}

// CreateProject validates input and creates a new project.
func (m *Manager) CreateProject(ctx context.Context, input *contract.CreateProjectInput) (contract.Project, error) {
	item, err := m.prepareCreateProject(ctx, input)
	if err != nil {
		return contract.Project{}, err
	}

	var created contract.Project
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next project list seq: %w", err)
		}
		id, err := m.ids.New()
		if err != nil {
			return fmt.Errorf("generate project id: %w", err)
		}
		now := m.clock.Now().UTC()
		item.ID = id.String()
		item.ListSeq = seq
		item.CreatedAt = now
		item.UpdatedAt = now
		created, err = m.repo.CreateProject(ctx, &item)
		if err != nil {
			return fmt.Errorf("insert project: %w", err)
		}
		published := created
		m.tx.AfterCommit(ctx, func(ctx context.Context) {
			m.publisher.PublishProjectUpdated(ctx, published.ListSeq, &published)
		})
		return nil
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("create project transaction: %w", err)
	}
	return created, nil
}

// UpdateProject applies partial updates to an active project.
func (m *Manager) UpdateProject(ctx context.Context, projectID string, patch *contract.UpdateProjectPatch) (contract.Project, error) {
	if patch == nil {
		patch = &contract.UpdateProjectPatch{}
	}
	if err := m.verifyPatchLead(ctx, patch); err != nil {
		return contract.Project{}, err
	}

	var updated contract.Project
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if current.ArchivedAt != nil {
			return contract.ErrProjectArchived
		}
		if err := applyProjectPatch(&current, patch); err != nil {
			return err
		}
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next project list seq: %w", err)
		}
		current.ListSeq = seq
		current.UpdatedAt = m.clock.Now().UTC()

		updated, err = m.repo.UpdateProject(ctx, &current)
		if err != nil {
			return fmt.Errorf("update project %s: %w", projectID, err)
		}
		resources, err := m.repo.ListResources(ctx, projectID)
		if err != nil {
			return fmt.Errorf("list project resources %s: %w", projectID, err)
		}
		updated.Resources = resources
		published := updated
		m.tx.AfterCommit(ctx, func(ctx context.Context) {
			m.publisher.PublishProjectUpdated(ctx, published.ListSeq, &published)
		})
		return nil
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("update project transaction: %w", err)
	}
	return updated, nil
}

// ArchiveProject marks a project as archived.
func (m *Manager) ArchiveProject(ctx context.Context, projectID string) (contract.Project, error) {
	var updated contract.Project
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if current.ArchivedAt != nil {
			resources, err := m.repo.ListResources(ctx, projectID)
			if err != nil {
				return fmt.Errorf("list project resources %s: %w", projectID, err)
			}
			current.Resources = resources
			updated = current
			return nil
		}
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next project list seq: %w", err)
		}
		now := m.clock.Now().UTC()
		updated, err = m.repo.ArchiveProject(ctx, projectID, now, seq, now)
		if err != nil {
			return fmt.Errorf("archive project %s: %w", projectID, err)
		}
		resources, err := m.repo.ListResources(ctx, projectID)
		if err != nil {
			return fmt.Errorf("list project resources %s: %w", projectID, err)
		}
		updated.Resources = resources
		published := updated
		m.tx.AfterCommit(ctx, func(ctx context.Context) {
			m.publisher.PublishProjectUpdated(ctx, published.ListSeq, &published)
		})
		return nil
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("archive project transaction: %w", err)
	}
	return updated, nil
}

// RestoreProject restores an archived project to active visibility.
func (m *Manager) RestoreProject(ctx context.Context, projectID string) (contract.Project, error) {
	var updated contract.Project
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		if current.ArchivedAt == nil {
			resources, err := m.repo.ListResources(ctx, projectID)
			if err != nil {
				return fmt.Errorf("list project resources %s: %w", projectID, err)
			}
			current.Resources = resources
			updated = current
			return nil
		}
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next project list seq: %w", err)
		}
		now := m.clock.Now().UTC()
		updated, err = m.repo.RestoreProject(ctx, projectID, seq, now)
		if err != nil {
			return fmt.Errorf("restore project %s: %w", projectID, err)
		}
		resources, err := m.repo.ListResources(ctx, projectID)
		if err != nil {
			return fmt.Errorf("list project resources %s: %w", projectID, err)
		}
		updated.Resources = resources
		published := updated
		m.tx.AfterCommit(ctx, func(ctx context.Context) {
			m.publisher.PublishProjectUpdated(ctx, published.ListSeq, &published)
		})
		return nil
	})
	if err != nil {
		return contract.Project{}, fmt.Errorf("restore project transaction: %w", err)
	}
	return updated, nil
}

// DeleteProject runs registered transactional hooks and removes the project row.
func (m *Manager) DeleteProject(ctx context.Context, projectID string) error {
	hooks := m.snapshotDeleteHooks()
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		if _, err := m.repo.GetProject(ctx, projectID); err != nil {
			return fmt.Errorf("load project %s: %w", projectID, err)
		}
		for _, hook := range hooks {
			if err := hook(ctx, projectID); err != nil {
				return fmt.Errorf("run project delete hook for %s: %w", projectID, err)
			}
		}
		deleted, err := m.repo.DeleteProject(ctx, projectID)
		if err != nil {
			return fmt.Errorf("delete project %s: %w", projectID, err)
		}
		if !deleted {
			return contract.ErrProjectNotFound
		}
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next project list seq: %w", err)
		}
		m.tx.AfterCommit(ctx, func(ctx context.Context) {
			m.publisher.PublishProjectDeleted(ctx, projectID, seq)
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete project transaction: %w", err)
	}
	return nil
}

func (m *Manager) snapshotDeleteHooks() []contract.ProjectDeleteHook {
	m.hookMu.RLock()
	defer m.hookMu.RUnlock()
	if len(m.deleteHooks) == 0 {
		return nil
	}
	out := make([]contract.ProjectDeleteHook, len(m.deleteHooks))
	copy(out, m.deleteHooks)
	return out
}

func applyProjectPatch(current *contract.Project, patch *contract.UpdateProjectPatch) error {
	if patch.Title != nil {
		title, err := validateTitle(*patch.Title)
		if err != nil {
			return err
		}
		current.Title = title
	}
	if patch.Description != nil {
		desc := strings.TrimSpace(*patch.Description)
		if utf8.RuneCountInString(desc) > maxDescriptionLen {
			return contract.ErrInvalidProjectTitle
		}
		current.Description = desc
	}
	if patch.Icon != nil {
		icon := strings.TrimSpace(*patch.Icon)
		if utf8.RuneCountInString(icon) > maxIconLen {
			return contract.ErrInvalidProjectTitle
		}
		current.Icon = icon
	}
	if patch.Status != nil {
		if !validStatus(*patch.Status) {
			return contract.ErrInvalidProjectStatus
		}
		current.Status = *patch.Status
	}
	if patch.Priority != nil {
		if !validPriority(*patch.Priority) {
			return contract.ErrInvalidProjectPriority
		}
		current.Priority = *patch.Priority
	}
	if err := applyLeadPatch(current, patch); err != nil {
		return err
	}
	if patch.ClearStartAt {
		current.StartAt = nil
	} else if patch.StartAt != nil {
		current.StartAt = normalizeTimePtr(patch.StartAt)
	}
	if patch.ClearDueAt {
		current.DueAt = nil
	} else if patch.DueAt != nil {
		current.DueAt = normalizeTimePtr(patch.DueAt)
	}
	return nil
}

func applyLeadPatch(current *contract.Project, patch *contract.UpdateProjectPatch) error {
	if patch.ClearLead {
		current.LeadKind = ""
		current.LeadID = ""
		return nil
	}
	if patch.LeadKind == nil && patch.LeadID == nil {
		return nil
	}
	kind := patch.LeadKind
	if kind == nil && current.LeadKind != "" {
		k := current.LeadKind
		kind = &k
	}
	id := patch.LeadID
	if id == nil && current.LeadID != "" {
		v := current.LeadID
		id = &v
	}
	leadKind, leadID, err := validateLead(kind, id)
	if err != nil {
		return err
	}
	current.LeadKind = leadKind
	current.LeadID = leadID
	return nil
}

func validateTitle(raw string) (string, error) {
	title := strings.TrimSpace(raw)
	if title == "" || utf8.RuneCountInString(title) > maxTitleLen {
		return "", contract.ErrInvalidProjectTitle
	}
	return title, nil
}

func validStatus(s contract.ProjectStatus) bool {
	switch s {
	case contract.ProjectStatusBacklog, contract.ProjectStatusPlanned, contract.ProjectStatusActive,
		contract.ProjectStatusPaused, contract.ProjectStatusCompleted, contract.ProjectStatusCancelled:
		return true
	default:
		return false
	}
}

func validPriority(p contract.Priority) bool {
	switch p {
	case contract.PriorityUrgent, contract.PriorityHigh, contract.PriorityMedium,
		contract.PriorityLow, contract.PriorityNone:
		return true
	default:
		return false
	}
}

func validateLead(kind *contract.ProjectLeadKind, id *string) (contract.ProjectLeadKind, string, error) {
	if kind == nil && id == nil {
		return "", "", nil
	}
	if kind == nil {
		return "", "", contract.ErrProjectLeadUnavailable
	}
	trimmedID := ""
	if id != nil {
		trimmedID = strings.TrimSpace(*id)
	}
	switch *kind {
	case contract.ProjectLeadKindUser:
		return contract.ProjectLeadKindUser, trimmedID, nil
	case contract.ProjectLeadKindAgent:
		if trimmedID == "" {
			return "", "", contract.ErrProjectLeadUnavailable
		}
		return contract.ProjectLeadKindAgent, trimmedID, nil
	default:
		return "", "", contract.ErrProjectLeadUnavailable
	}
}

func (m *Manager) prepareCreateProject(ctx context.Context, input *contract.CreateProjectInput) (contract.Project, error) {
	if input == nil {
		return contract.Project{}, contract.ErrInvalidProjectTitle
	}
	title, err := validateTitle(input.Title)
	if err != nil {
		return contract.Project{}, err
	}
	status, err := resolveCreateStatus(input.Status)
	if err != nil {
		return contract.Project{}, err
	}
	priority, err := resolveCreatePriority(input.Priority)
	if err != nil {
		return contract.Project{}, err
	}
	leadKind, leadID, err := validateLead(input.LeadKind, input.LeadID)
	if err != nil {
		return contract.Project{}, err
	}
	if leadKind == contract.ProjectLeadKindAgent {
		if err := m.agents.VerifyActiveLeadAgent(ctx, leadID); err != nil {
			return contract.Project{}, fmt.Errorf("verify lead agent %s: %w", leadID, err)
		}
	}
	desc := strings.TrimSpace(input.Description)
	if utf8.RuneCountInString(desc) > maxDescriptionLen {
		return contract.Project{}, contract.ErrInvalidProjectTitle
	}
	icon := strings.TrimSpace(input.Icon)
	if utf8.RuneCountInString(icon) > maxIconLen {
		return contract.Project{}, contract.ErrInvalidProjectTitle
	}
	return contract.Project{
		Title:       title,
		Description: desc,
		Icon:        icon,
		Status:      status,
		Priority:    priority,
		LeadKind:    leadKind,
		LeadID:      leadID,
		StartAt:     normalizeTimePtr(input.StartAt),
		DueAt:       normalizeTimePtr(input.DueAt),
	}, nil
}

func (m *Manager) verifyPatchLead(ctx context.Context, patch *contract.UpdateProjectPatch) error {
	if patch.ClearLead || patch.LeadKind == nil || *patch.LeadKind != contract.ProjectLeadKindAgent {
		return nil
	}
	if patch.LeadID == nil || strings.TrimSpace(*patch.LeadID) == "" {
		return contract.ErrProjectLeadUnavailable
	}
	if err := m.agents.VerifyActiveLeadAgent(ctx, strings.TrimSpace(*patch.LeadID)); err != nil {
		return fmt.Errorf("verify lead agent: %w", err)
	}
	return nil
}

func resolveCreateStatus(status *contract.ProjectStatus) (contract.ProjectStatus, error) {
	if status == nil {
		return contract.ProjectStatusActive, nil
	}
	if !validStatus(*status) {
		return "", contract.ErrInvalidProjectStatus
	}
	return *status, nil
}

func resolveCreatePriority(priority *contract.Priority) (contract.Priority, error) {
	if priority == nil {
		return contract.PriorityNone, nil
	}
	if !validPriority(*priority) {
		return "", contract.ErrInvalidProjectPriority
	}
	return *priority, nil
}

func normalizeTimePtr(ts *time.Time) *time.Time {
	if ts == nil {
		return nil
	}
	utc := ts.UTC()
	return &utc
}
