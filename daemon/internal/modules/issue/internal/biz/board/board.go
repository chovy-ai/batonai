// Package board implements core issue CRUD, status catalog validation, position ordering,
// attachment lifecycle, project deletion decoupling, and trigger hooks.
package board

import (
	"context"
	"fmt"
	"slices"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const (
	maxTitleLen       = 200
	maxDescriptionLen = 100000
	maxBatchSize      = 100
	maxPathsPerItem   = 64
	positionStep      = 1000.0
	minPositionGap    = 1e-6
)

// Tx controls SQLite transaction boundaries and post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// PositionRow pairs an issue ID with its column ordering position.
type PositionRow struct {
	ID       string
	Position float64
}

// ProjectStatRow is a raw grouped count row for project statistics.
type ProjectStatRow struct {
	ProjectID   string
	Category    contract.StatusCategory
	Count       int
	ActiveTasks int
}

// Repository persists issues, statuses, files, labels, and activities.
type Repository interface {
	NextIssueNumber(ctx context.Context) (int64, error)
	NextIssueListSeq(ctx context.Context) (int64, error)
	CurrentIssueListSeq(ctx context.Context) (int64, error)
	ListStatuses(ctx context.Context, includeArchived bool) ([]contract.IssueStatus, error)
	GetStatus(ctx context.Context, key string) (contract.IssueStatus, error)
	CreateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error)
	GetIssue(ctx context.Context, issueID string) (contract.Issue, error)
	ListIssues(ctx context.Context, filter *contract.IssueFilter) ([]contract.Issue, error)
	ListIssuesAfterSeq(ctx context.Context, afterSeq int64) ([]contract.Issue, error)
	ListSubIssues(ctx context.Context, parentIssueID string) ([]contract.Issue, error)
	ListIssuesByProject(ctx context.Context, projectID string) ([]contract.Issue, error)
	MaxIssuePositionInStatus(ctx context.Context, status string) (float64, error)
	ListIssuePositionsInStatus(ctx context.Context, status string) ([]PositionRow, error)
	UpdateIssuePosition(ctx context.Context, issueID string, position float64) error
	UpdateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error)
	DetachIssueFromProject(ctx context.Context, issueID string, listSeq int64, updatedAt time.Time) error
	DeleteIssue(ctx context.Context, issueID string) (bool, error)
	GetProjectIssueStatsRows(ctx context.Context) ([]ProjectStatRow, error)
	ListIssueFiles(ctx context.Context, issueID string) ([]contract.FileRef, error)
	ListAllIssueFiles(ctx context.Context) (map[string][]contract.FileRef, error)
	ReplaceIssueFiles(ctx context.Context, issueID string, files []contract.FileRef, createdAt time.Time) error
	ListIssueLabels(ctx context.Context, issueID string) ([]contract.IssueLabel, error)
	ListAllIssueLabels(ctx context.Context) (map[string][]contract.IssueLabel, error)
	GetLabel(ctx context.Context, labelID string) (contract.IssueLabel, error)
	SetIssueLabels(ctx context.Context, issueID string, labelIDs []string) error
	DeleteProjectLabels(ctx context.Context, projectID string) error
	ListAllCommentIDsByIssue(ctx context.Context, issueID string) ([]string, error)
	CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error)
}

// ProjectLookup verifies project existence.
type ProjectLookup interface {
	VerifyProjectExists(ctx context.Context, projectID string) error
}

// AgentLookup verifies active agent assignees.
type AgentLookup interface {
	VerifyActiveAgent(ctx context.Context, agentID string) error
}

// PathValidator canonicalizes and validates optional issue cwd and local PathRef entries.
type PathValidator interface {
	ValidateCwd(ctx context.Context, rawPath string) (string, error)
	ValidatePaths(paths []contract.PathRef) ([]contract.PathRef, error)
}

// FileStorage resolves file metadata outside transactions and manages transactional retain/release.
type FileStorage interface {
	ResolveFiles(ctx context.Context, fileIDs []string) ([]contract.FileRef, error)
	ReplaceOwnerFiles(ctx context.Context, ownerKind, ownerID string, fileIDs []string) error
	ReleaseOwner(ctx context.Context, ownerKind, ownerID string) error
}

// EventPublisher emits post-commit issue and activity notifications.
type EventPublisher interface {
	PublishIssueUpdated(ctx context.Context, listSeq int64, item *contract.Issue)
	PublishIssueDeleted(ctx context.Context, issueID string, listSeq int64)
	PublishActivityCreated(ctx context.Context, item *contract.IssueActivity)
}

// ExecutionHooks bridges board mutations to the execution engine without circular imports.
type ExecutionHooks interface {
	EnqueueInTx(ctx context.Context, issue *contract.Issue, agentID string, kind contract.TriggerKind, commentID string, forceFresh bool) (contract.IssueTask, error)
	CancelForIssueInTx(ctx context.Context, issueID, callerTaskID string) (hasRunning bool, err error)
	PrepareIssueDeleteInTx(ctx context.Context, issueID string) ([]func(context.Context) error, error)
	RemoveWorktreeAfterCommit(ctx context.Context, issue *contract.Issue)
}

// Manager implements contract.IssueService and coordinates board mutations with label and execution hooks.
type Manager struct {
	repo      Repository
	labels    *label.Manager
	projects  ProjectLookup
	agents    AgentLookup
	paths     PathValidator
	files     FileStorage
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator

	hookMu sync.RWMutex
	hooks  ExecutionHooks
}

var _ contract.IssueService = (*Manager)(nil)

// New constructs a board Manager.
func New(
	repo Repository,
	labels *label.Manager,
	projects ProjectLookup,
	agents AgentLookup,
	paths PathValidator,
	files FileStorage,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
) *Manager {
	return &Manager{
		repo:      repo,
		labels:    labels,
		projects:  projects,
		agents:    agents,
		paths:     paths,
		files:     files,
		publisher: publisher,
		tx:        tx,
		clock:     clk,
		ids:       ids,
	}
}

// SetExecutionHooks registers the execution engine callbacks during module assembly.
func (m *Manager) SetExecutionHooks(hooks ExecutionHooks) {
	m.hookMu.Lock()
	m.hooks = hooks
	m.hookMu.Unlock()
}

// ListStatuses returns the issue status catalog.
func (m *Manager) ListStatuses(ctx context.Context, includeArchived bool) ([]contract.IssueStatus, error) {
	var out []contract.IssueStatus
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		items, err := m.repo.ListStatuses(ctx, includeArchived)
		if err != nil {
			return fmt.Errorf("list issue statuses: %w", err)
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list issue statuses transaction: %w", err)
	}
	return out, nil
}

// ListIssues returns a filtered snapshot or all incremental changes after filter.AfterListSeq.
func (m *Manager) ListIssues(ctx context.Context, filter *contract.IssueFilter) (contract.IssueList, error) {
	if filter == nil {
		filter = &contract.IssueFilter{}
	}
	var out contract.IssueList
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		seq, err := m.repo.CurrentIssueListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read issue list seq: %w", err)
		}
		var issues []contract.Issue
		if filter.AfterListSeq > 0 {
			issues, err = m.repo.ListIssuesAfterSeq(ctx, filter.AfterListSeq)
		} else {
			issues, err = m.repo.ListIssues(ctx, filter)
		}
		if err != nil {
			return fmt.Errorf("list issues: %w", err)
		}
		filesByIssue, err := m.repo.ListAllIssueFiles(ctx)
		if err != nil {
			return fmt.Errorf("list all issue files: %w", err)
		}
		labelsByIssue, err := m.repo.ListAllIssueLabels(ctx)
		if err != nil {
			return fmt.Errorf("list all issue labels: %w", err)
		}
		filtered := make([]contract.Issue, 0, len(issues))
		for i := range issues {
			issues[i].Files = filesByIssue[issues[i].ID]
			issues[i].Labels = labelsByIssue[issues[i].ID]
			if filter.AfterListSeq == 0 && len(filter.LabelIDs) > 0 && !matchesAllLabels(issues[i].Labels, filter.LabelIDs) {
				continue
			}
			filtered = append(filtered, issues[i])
		}
		out = contract.IssueList{ListSeq: seq, Issues: filtered}
		return nil
	})
	if err != nil {
		return contract.IssueList{}, fmt.Errorf("list issues transaction: %w", err)
	}
	return out, nil
}

// GetIssue returns one issue hydrated with its files and labels.
func (m *Manager) GetIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	var out contract.Issue
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		item, err := m.hydrateIssue(ctx, issueID)
		if err != nil {
			return err
		}
		out = item
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("get issue transaction: %w", err)
	}
	return out, nil
}

// ListSubIssues returns non-archived direct child issues of parentIssueID.
func (m *Manager) ListSubIssues(ctx context.Context, parentIssueID string) ([]contract.Issue, error) {
	var out []contract.Issue
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		items, err := m.repo.ListSubIssues(ctx, parentIssueID)
		if err != nil {
			return fmt.Errorf("list sub issues for %s: %w", parentIssueID, err)
		}
		filesByIssue, err := m.repo.ListAllIssueFiles(ctx)
		if err != nil {
			return fmt.Errorf("list issue files: %w", err)
		}
		labelsByIssue, err := m.repo.ListAllIssueLabels(ctx)
		if err != nil {
			return fmt.Errorf("list issue labels: %w", err)
		}
		for i := range items {
			items[i].Files = filesByIssue[items[i].ID]
			items[i].Labels = labelsByIssue[items[i].ID]
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list sub issues transaction: %w", err)
	}
	return out, nil
}

// AncestryDepth returns the nesting depth of issueID (root issue has depth 0).
func (m *Manager) AncestryDepth(ctx context.Context, issueID string) (int, error) {
	depth := 0
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		currID := issueID
		visited := map[string]bool{currID: true}
		for currID != "" {
			item, err := m.repo.GetIssue(ctx, currID)
			if err != nil {
				return fmt.Errorf("load ancestor issue %s: %w", currID, err)
			}
			if item.ParentIssueID == "" {
				break
			}
			if visited[item.ParentIssueID] {
				return contract.ErrIssueParentCycle
			}
			visited[item.ParentIssueID] = true
			depth++
			currID = item.ParentIssueID
		}
		return nil
	})
	if err != nil {
		return 0, fmt.Errorf("compute ancestry depth: %w", err)
	}
	return depth, nil
}

// GetProjectIssueStats returns aggregated issue counts grouped by project ID.
func (m *Manager) GetProjectIssueStats(ctx context.Context, projectIDs []string) ([]contract.ProjectIssueStats, error) {
	var out []contract.ProjectIssueStats
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		rows, err := m.repo.GetProjectIssueStatsRows(ctx)
		if err != nil {
			return fmt.Errorf("query project issue stats: %w", err)
		}
		out = aggregateProjectIssueStats(rows, projectIDs)
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("get project issue stats transaction: %w", err)
	}
	return out, nil
}

// HandleProjectDeleted runs inside modules/project.DeleteProject's SQLite write transaction
// to atomically detach issues, delete project-scoped labels, bump list_seq, and publish updates.
func (m *Manager) HandleProjectDeleted(ctx context.Context, projectID string) error {
	issues, err := m.repo.ListIssuesByProject(ctx, projectID)
	if err != nil {
		return fmt.Errorf("list issues for deleted project %s: %w", projectID, err)
	}
	if err := m.repo.DeleteProjectLabels(ctx, projectID); err != nil {
		return fmt.Errorf("delete labels for deleted project %s: %w", projectID, err)
	}
	now := m.clock.Now().UTC()
	for i := range issues {
		seq, err := m.repo.NextIssueListSeq(ctx)
		if err != nil {
			return fmt.Errorf("next issue list seq on project delete: %w", err)
		}
		if err := m.repo.DetachIssueFromProject(ctx, issues[i].ID, seq, now); err != nil {
			return fmt.Errorf("detach issue %s from project %s: %w", issues[i].ID, projectID, err)
		}
		hydrated, err := m.hydrateIssue(ctx, issues[i].ID)
		if err != nil {
			return err
		}
		published := hydrated
		m.tx.AfterCommit(ctx, func(postCtx context.Context) {
			m.publisher.PublishIssueUpdated(postCtx, published.ListSeq, &published)
		})
	}
	return nil
}

// ListLabels delegates to label.Manager.
func (m *Manager) ListLabels(ctx context.Context, projectID *string) ([]contract.IssueLabel, error) {
	items, err := m.labels.ListLabels(ctx, projectID)
	if err != nil {
		return nil, fmt.Errorf("list labels: %w", err)
	}
	return items, nil
}

// CreateLabel delegates to label.Manager.
func (m *Manager) CreateLabel(ctx context.Context, input contract.CreateLabelInput) (contract.IssueLabel, error) {
	item, err := m.labels.CreateLabel(ctx, input)
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("create label: %w", err)
	}
	return item, nil
}

// UpdateLabel delegates to label.Manager.
func (m *Manager) UpdateLabel(ctx context.Context, labelID string, patch contract.UpdateLabelPatch) (contract.IssueLabel, error) {
	item, err := m.labels.UpdateLabel(ctx, labelID, patch)
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("update label: %w", err)
	}
	return item, nil
}

// DeleteLabel delegates to label.Manager.
func (m *Manager) DeleteLabel(ctx context.Context, labelID string) error {
	if err := m.labels.DeleteLabel(ctx, labelID); err != nil {
		return fmt.Errorf("delete label: %w", err)
	}
	return nil
}

// SetIssueLabels replaces the label bindings on an issue.
func (m *Manager) SetIssueLabels(ctx context.Context, issueID string, labelIDs []string) (contract.Issue, error) {
	ids := slices.Clone(labelIDs)
	return m.UpdateIssue(ctx, issueID, &contract.UpdateIssuePatch{LabelIDs: &ids})
}

func (m *Manager) executionHooks() ExecutionHooks {
	m.hookMu.RLock()
	defer m.hookMu.RUnlock()
	return m.hooks
}

func (m *Manager) hydrateIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	item, err := m.repo.GetIssue(ctx, issueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("load issue %s: %w", issueID, err)
	}
	files, err := m.repo.ListIssueFiles(ctx, issueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("load files for issue %s: %w", issueID, err)
	}
	labels, err := m.repo.ListIssueLabels(ctx, issueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("load labels for issue %s: %w", issueID, err)
	}
	item.Files = files
	item.Labels = labels
	return item, nil
}

func aggregateProjectIssueStats(rows []ProjectStatRow, projectIDs []string) []contract.ProjectIssueStats {
	filterSet := make(map[string]bool, len(projectIDs))
	byProject := make(map[string]*contract.ProjectIssueStats, len(projectIDs))
	for _, id := range projectIDs {
		filterSet[id] = true
		byProject[id] = &contract.ProjectIssueStats{ProjectID: id}
	}
	for _, row := range rows {
		if len(filterSet) > 0 && !filterSet[row.ProjectID] {
			continue
		}
		stat := byProject[row.ProjectID]
		if stat == nil {
			stat = &contract.ProjectIssueStats{ProjectID: row.ProjectID}
			byProject[row.ProjectID] = stat
		}
		addStatRow(stat, row)
	}
	if len(projectIDs) > 0 {
		out := make([]contract.ProjectIssueStats, 0, len(projectIDs))
		for _, id := range projectIDs {
			out = append(out, *byProject[id])
		}
		return out
	}
	out := make([]contract.ProjectIssueStats, 0, len(byProject))
	for _, stat := range byProject {
		out = append(out, *stat)
	}
	slices.SortFunc(out, func(a, b contract.ProjectIssueStats) int {
		if a.ProjectID < b.ProjectID {
			return -1
		}
		if a.ProjectID > b.ProjectID {
			return 1
		}
		return 0
	})
	return out
}

func addStatRow(stat *contract.ProjectIssueStats, row ProjectStatRow) {
	stat.Total += row.Count
	stat.ActiveTasks += row.ActiveTasks
	switch row.Category {
	case contract.CategoryUnstarted:
		stat.Unstarted += row.Count
	case contract.CategoryStarted:
		stat.Started += row.Count
	case contract.CategoryDone:
		stat.Done += row.Count
	case contract.CategoryClosed:
		stat.Closed += row.Count
	}
}

func matchesAllLabels(assigned []contract.IssueLabel, required []string) bool {
	have := make(map[string]bool, len(assigned))
	for i := range assigned {
		have[assigned[i].ID] = true
	}
	for _, id := range required {
		if !have[id] {
			return false
		}
	}
	return true
}
