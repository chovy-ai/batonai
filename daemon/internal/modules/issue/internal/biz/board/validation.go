package board

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

type preparedCreate struct {
	projectID    string
	parentID     string
	title        string
	description  string
	files        []contract.FileRef
	paths        []contract.PathRef
	status       string
	priority     contract.Priority
	hasPosition  bool
	position     float64
	cwd          string
	assigneeKind contract.AssigneeKind
	assigneeID   string
	creatorKind  contract.ActorKind
	creatorID    string
	labelIDs     []string
}

type preparedUpdate struct {
	hasProject     bool
	projectID      string
	hasTitle       bool
	title          string
	hasDescription bool
	description    string
	hasFiles       bool
	files          []contract.FileRef
	hasPaths       bool
	paths          []contract.PathRef
	hasPriority    bool
	priority       contract.Priority
	hasCwd         bool
	cwd            string
	hasAssignee    bool
	assigneeKind   contract.AssigneeKind
	assigneeID     string
	hasLabels      bool
	labelIDs       []string
}

func (m *Manager) prepareCreateInput(ctx context.Context, input *contract.CreateIssueInput) (preparedCreate, error) {
	if input == nil {
		return preparedCreate{}, contract.ErrInvalidIssueTitle
	}
	title, desc, err := validateTitleAndDescription(input.Title, input.Description)
	if err != nil {
		return preparedCreate{}, err
	}
	priority, err := resolvePriorityOrDefault(input.Priority)
	if err != nil {
		return preparedCreate{}, err
	}
	projectID, err := m.verifyOptionalProjectID(ctx, input.ProjectID)
	if err != nil {
		return preparedCreate{}, err
	}
	cwd, err := m.validateOptionalCwd(ctx, input.Cwd)
	if err != nil {
		return preparedCreate{}, err
	}
	paths, err := m.validateOptionalPaths(input.Paths)
	if err != nil {
		return preparedCreate{}, err
	}
	files, err := m.resolveOptionalFiles(ctx, input.FileIDs)
	if err != nil {
		return preparedCreate{}, err
	}
	assigneeKind, assigneeID, err := m.validateAssignee(ctx, input.AssigneeKind, input.AssigneeID)
	if err != nil {
		return preparedCreate{}, err
	}
	out := preparedCreate{
		projectID:    projectID,
		parentID:     trimmedPtr(input.ParentIssueID),
		title:        title,
		description:  desc,
		files:        files,
		paths:        paths,
		status:       resolveStatusOrDefault(input.Status),
		priority:     priority,
		cwd:          cwd,
		assigneeKind: assigneeKind,
		assigneeID:   assigneeID,
		creatorKind:  resolveCreatorKind(input.CreatorKind),
		creatorID:    strings.TrimSpace(input.CreatorID),
		labelIDs:     dedupeNonEmpty(input.LabelIDs),
	}
	if input.Position != nil {
		out.hasPosition = true
		out.position = *input.Position
	}
	return out, nil
}

func (m *Manager) prepareUpdatePatch(ctx context.Context, patch *contract.UpdateIssuePatch) (preparedUpdate, error) {
	var prep preparedUpdate
	if patch == nil {
		return prep, nil
	}
	if err := m.prepareUpdateScalars(ctx, patch, &prep); err != nil {
		return preparedUpdate{}, err
	}
	if err := m.prepareUpdateRelations(ctx, patch, &prep); err != nil {
		return preparedUpdate{}, err
	}
	return prep, nil
}

func (m *Manager) prepareUpdateScalars(ctx context.Context, patch *contract.UpdateIssuePatch, prep *preparedUpdate) error {
	if patch.ProjectID != nil && !patch.ClearProject {
		pid, err := m.verifyOptionalProjectID(ctx, patch.ProjectID)
		if err != nil {
			return err
		}
		prep.hasProject = true
		prep.projectID = pid
	}
	if patch.Title != nil {
		title, err := validateTitle(*patch.Title)
		if err != nil {
			return err
		}
		prep.hasTitle = true
		prep.title = title
	}
	if patch.Description != nil {
		desc := strings.TrimSpace(*patch.Description)
		if utf8.RuneCountInString(desc) > maxDescriptionLen {
			return contract.ErrInvalidIssueTitle
		}
		prep.hasDescription = true
		prep.description = desc
	}
	if patch.Priority != nil {
		if !validPriority(*patch.Priority) {
			return contract.ErrInvalidIssuePriority
		}
		prep.hasPriority = true
		prep.priority = *patch.Priority
	}
	return nil
}

func (m *Manager) prepareUpdateRelations(ctx context.Context, patch *contract.UpdateIssuePatch, prep *preparedUpdate) error {
	if patch.Cwd != nil {
		cwd, err := m.validateOptionalCwd(ctx, *patch.Cwd)
		if err != nil {
			return err
		}
		prep.hasCwd = true
		prep.cwd = cwd
	}
	if patch.Paths != nil {
		paths, err := m.validateOptionalPaths(*patch.Paths)
		if err != nil {
			return err
		}
		prep.hasPaths = true
		prep.paths = paths
	}
	if patch.FileIDs != nil {
		files, err := m.resolveOptionalFiles(ctx, *patch.FileIDs)
		if err != nil {
			return err
		}
		prep.hasFiles = true
		prep.files = files
	}
	if !patch.ClearAssignee && (patch.AssigneeKind != nil || patch.AssigneeID != nil) {
		kind, id, err := m.validateAssignee(ctx, patch.AssigneeKind, patch.AssigneeID)
		if err != nil {
			return err
		}
		prep.hasAssignee = true
		prep.assigneeKind = kind
		prep.assigneeID = id
	}
	if patch.LabelIDs != nil {
		prep.hasLabels = true
		prep.labelIDs = dedupeNonEmpty(*patch.LabelIDs)
	}
	return nil
}

func (m *Manager) verifyOptionalProjectID(ctx context.Context, raw *string) (string, error) {
	pid := trimmedPtr(raw)
	if pid == "" || m.projects == nil {
		return pid, nil
	}
	if err := m.projects.VerifyProjectExists(ctx, pid); err != nil {
		return "", fmt.Errorf("verify project %s: %w", pid, err)
	}
	return pid, nil
}

func validateTitleAndDescription(rawTitle, rawDesc string) (string, string, error) {
	title, err := validateTitle(rawTitle)
	if err != nil {
		return "", "", err
	}
	desc := strings.TrimSpace(rawDesc)
	if utf8.RuneCountInString(desc) > maxDescriptionLen {
		return "", "", contract.ErrInvalidIssueTitle
	}
	return title, desc, nil
}

func resolveStatusOrDefault(raw *string) string {
	if s := trimmedPtr(raw); s != "" {
		return s
	}
	return contract.StatusTodo
}

func resolvePriorityOrDefault(raw *contract.Priority) (contract.Priority, error) {
	if raw == nil {
		return contract.PriorityNone, nil
	}
	if !validPriority(*raw) {
		return "", contract.ErrInvalidIssuePriority
	}
	return *raw, nil
}

func resolveCreatorKind(kind contract.ActorKind) contract.ActorKind {
	if kind == "" {
		return contract.ActorKindUser
	}
	return kind
}

func trimmedPtr(raw *string) string {
	if raw == nil {
		return ""
	}
	return strings.TrimSpace(*raw)
}

func (m *Manager) validateOptionalCwd(ctx context.Context, raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", nil
	}
	if m.paths == nil {
		return trimmed, nil
	}
	canonical, err := m.paths.ValidateCwd(ctx, trimmed)
	if err != nil {
		return "", fmt.Errorf("validate issue cwd: %w", err)
	}
	return canonical, nil
}

func (m *Manager) validateOptionalPaths(raw []contract.PathRef) ([]contract.PathRef, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	if len(raw) > maxPathsPerItem {
		return nil, contract.ErrInvalidIssueFile
	}
	if m.paths == nil {
		return raw, nil
	}
	validated, err := m.paths.ValidatePaths(raw)
	if err != nil {
		return nil, fmt.Errorf("validate issue paths: %w", err)
	}
	return validated, nil
}

func (m *Manager) resolveOptionalFiles(ctx context.Context, fileIDs []string) ([]contract.FileRef, error) {
	unique := dedupeNonEmpty(fileIDs)
	if len(unique) == 0 {
		return nil, nil
	}
	if m.files == nil {
		out := make([]contract.FileRef, 0, len(unique))
		for _, id := range unique {
			out = append(out, contract.FileRef{ID: id})
		}
		return out, nil
	}
	refs, err := m.files.ResolveFiles(ctx, unique)
	if err != nil {
		return nil, fmt.Errorf("resolve issue files: %w", err)
	}
	return refs, nil
}

func (m *Manager) validateAssignee(ctx context.Context, kind *contract.AssigneeKind, id *string) (contract.AssigneeKind, string, error) {
	if kind == nil && id == nil {
		return "", "", nil
	}
	if kind == nil {
		return "", "", contract.ErrIssueAssigneeUnavailable
	}
	trimmedID := ""
	if id != nil {
		trimmedID = strings.TrimSpace(*id)
	}
	switch *kind {
	case contract.AssigneeKindUser:
		return contract.AssigneeKindUser, trimmedID, nil
	case contract.AssigneeKindAgent:
		if trimmedID == "" {
			return "", "", contract.ErrIssueAssigneeUnavailable
		}
		if m.agents != nil {
			if err := m.agents.VerifyActiveAgent(ctx, trimmedID); err != nil {
				return "", "", fmt.Errorf("verify assignee agent %s: %w", trimmedID, err)
			}
		}
		return contract.AssigneeKindAgent, trimmedID, nil
	default:
		return "", "", contract.ErrIssueAssigneeUnavailable
	}
}

func (m *Manager) requireActiveStatus(ctx context.Context, key string) (contract.IssueStatus, error) {
	status, err := m.repo.GetStatus(ctx, key)
	if err != nil {
		return contract.IssueStatus{}, contract.ErrInvalidIssueStatus
	}
	if status.ArchivedAt != nil {
		return contract.IssueStatus{}, contract.ErrInvalidIssueStatus
	}
	return status, nil
}

func (m *Manager) verifyParentNoCycleInTx(ctx context.Context, issueID, parentID string) error {
	if parentID == "" {
		return nil
	}
	if parentID == issueID {
		return contract.ErrIssueParentCycle
	}
	currID := parentID
	visited := map[string]bool{issueID: true}
	for currID != "" {
		if visited[currID] {
			return contract.ErrIssueParentCycle
		}
		visited[currID] = true
		parent, err := m.repo.GetIssue(ctx, currID)
		if err != nil {
			return fmt.Errorf("verify parent issue %s: %w", currID, err)
		}
		currID = parent.ParentIssueID
	}
	return nil
}

func (m *Manager) verifyLabelsInTx(ctx context.Context, projectID string, labelIDs []string) error {
	for _, id := range labelIDs {
		lbl, err := m.repo.GetLabel(ctx, id)
		if err != nil {
			return fmt.Errorf("verify label %s: %w", id, err)
		}
		if lbl.ProjectID != "" && lbl.ProjectID != projectID {
			return contract.ErrIssueLabelNotFound
		}
	}
	return nil
}

func validateTitle(raw string) (string, error) {
	title := strings.TrimSpace(raw)
	if title == "" || utf8.RuneCountInString(title) > maxTitleLen {
		return "", contract.ErrInvalidIssueTitle
	}
	return title, nil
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

func dedupeNonEmpty(values []string) []string {
	if len(values) == 0 {
		return nil
	}
	seen := make(map[string]bool, len(values))
	out := make([]string, 0, len(values))
	for _, raw := range values {
		v := strings.TrimSpace(raw)
		if v == "" || seen[v] {
			continue
		}
		seen[v] = true
		out = append(out, v)
	}
	return out
}

func normalizeTimePtr(ts *time.Time) *time.Time {
	if ts == nil {
		return nil
	}
	utc := ts.UTC()
	return &utc
}
