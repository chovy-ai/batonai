package board

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/trigger"
)

// CreateIssue validates inputs, persists the issue and attachments, and evaluates automatic triggers.
func (m *Manager) CreateIssue(ctx context.Context, input *contract.CreateIssueInput) (contract.Issue, error) {
	prep, err := m.prepareCreateInput(ctx, input)
	if err != nil {
		return contract.Issue{}, err
	}
	var created contract.Issue
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		item, err := m.createIssueInTx(ctx, input, &prep)
		if err != nil {
			return err
		}
		created = item
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("create issue transaction: %w", err)
	}
	return created, nil
}

// UpdateIssue applies partial updates, enforces optimistic locking, and runs Multica trigger rules.
func (m *Manager) UpdateIssue(ctx context.Context, issueID string, patch *contract.UpdateIssuePatch) (contract.Issue, error) {
	if patch == nil {
		patch = &contract.UpdateIssuePatch{}
	}
	prep, err := m.prepareUpdatePatch(ctx, patch)
	if err != nil {
		return contract.Issue{}, err
	}
	var updated contract.Issue
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		item, err := m.applyUpdateInTx(ctx, issueID, patch, &prep)
		if err != nil {
			return err
		}
		updated = item
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("update issue transaction: %w", err)
	}
	return updated, nil
}

// MoveIssue changes an issue's status and column position with optional revision check.
func (m *Manager) MoveIssue(ctx context.Context, issueID, status string, position float64, expectedRevision *int64) (contract.Issue, error) {
	return m.UpdateIssue(ctx, issueID, &contract.UpdateIssuePatch{
		ExpectedRevision: expectedRevision,
		Status:           &status,
		Position:         &position,
	})
}

// BatchUpdateIssues atomically applies a homogeneous patch to up to 100 issues.
func (m *Manager) BatchUpdateIssues(ctx context.Context, patch *contract.BatchUpdatePatch) ([]contract.Issue, error) {
	if patch == nil || len(patch.IssueIDs) == 0 || len(patch.IssueIDs) > maxBatchSize {
		return nil, contract.ErrInvalidBatchSize
	}
	singlePatch := &contract.UpdateIssuePatch{
		Status:        patch.Status,
		Priority:      patch.Priority,
		ProjectID:     patch.ProjectID,
		ClearProject:  patch.ClearProject,
		AssigneeKind:  patch.AssigneeKind,
		AssigneeID:    patch.AssigneeID,
		ClearAssignee: patch.ClearAssignee,
	}
	prep, err := m.prepareUpdatePatch(ctx, singlePatch)
	if err != nil {
		return nil, err
	}
	results := make([]contract.Issue, 0, len(patch.IssueIDs))
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		for _, issueID := range patch.IssueIDs {
			item, err := m.applyUpdateInTx(ctx, issueID, singlePatch, &prep)
			if err != nil {
				return err
			}
			results = append(results, item)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("batch update issues transaction: %w", err)
	}
	return results, nil
}

// ArchiveIssue archives an issue, cancels queued/preparing tasks, interrupts running tasks, and cleans up worktree.
func (m *Manager) ArchiveIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	var updated contract.Issue
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		item, err := m.archiveIssueInTx(ctx, issueID)
		if err != nil {
			return err
		}
		updated = item
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("archive issue transaction: %w", err)
	}
	return updated, nil
}

// RestoreIssue restores an archived issue to active visibility.
func (m *Manager) RestoreIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	var updated contract.Issue
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := m.repo.GetIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		if current.ArchivedAt == nil {
			hydrated, err := m.hydrateIssue(ctx, issueID)
			if err != nil {
				return err
			}
			updated = hydrated
			return nil
		}
		now := m.clock.Now().UTC()
		seq, err := m.repo.NextIssueListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate issue list seq: %w", err)
		}
		current.ArchivedAt = nil
		current.Revision++
		current.ListSeq = seq
		current.LastActivityAt = now
		current.UpdatedAt = now
		if _, err := m.repo.UpdateIssue(ctx, &current); err != nil {
			return fmt.Errorf("restore issue %s: %w", issueID, err)
		}
		act, err := m.recordActivityInTx(ctx, issueID, contract.ActorKindUser, "", contract.ActionIssueRestored, nil, now)
		if err != nil {
			return err
		}
		hydrated, err := m.hydrateIssue(ctx, issueID)
		if err != nil {
			return err
		}
		updated = hydrated
		publishedIssue := hydrated
		publishedAct := act
		m.tx.AfterCommit(ctx, func(postCtx context.Context) {
			m.publisher.PublishIssueUpdated(postCtx, publishedIssue.ListSeq, &publishedIssue)
			m.publisher.PublishActivityCreated(postCtx, &publishedAct)
		})
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("restore issue transaction: %w", err)
	}
	return updated, nil
}

// DeleteIssue releases all filestore references, schedules session process shutdown, removes worktree, and deletes the row.
func (m *Manager) DeleteIssue(ctx context.Context, issueID string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		return m.deleteIssueInTx(ctx, issueID)
	})
	if err != nil {
		return fmt.Errorf("delete issue transaction: %w", err)
	}
	return nil
}

func (m *Manager) createIssueInTx(
	ctx context.Context,
	input *contract.CreateIssueInput,
	prep *preparedCreate,
) (contract.Issue, error) {
	statusRow, err := m.verifyCreateRefsInTx(ctx, prep)
	if err != nil {
		return contract.Issue{}, err
	}
	item, err := m.buildNewIssueInTx(ctx, input, prep)
	if err != nil {
		return contract.Issue{}, err
	}
	created, err := m.repo.CreateIssue(ctx, &item)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("insert issue: %w", err)
	}
	if err := m.attachCreateExtrasInTx(ctx, &created, prep, created.CreatedAt); err != nil {
		return contract.Issue{}, err
	}
	act, err := m.recordActivityInTx(ctx, created.ID, prep.creatorKind, prep.creatorID, contract.ActionIssueCreated, map[string]any{
		"status": created.Status, "priority": created.Priority,
	}, created.CreatedAt)
	if err != nil {
		return contract.Issue{}, err
	}
	if err := m.runCreateTriggerInTx(ctx, &created, statusRow.Category); err != nil {
		return contract.Issue{}, err
	}
	hydrated, err := m.hydrateIssue(ctx, created.ID)
	if err != nil {
		return contract.Issue{}, err
	}
	publishedIssue := hydrated
	publishedAct := act
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishIssueUpdated(postCtx, publishedIssue.ListSeq, &publishedIssue)
		m.publisher.PublishActivityCreated(postCtx, &publishedAct)
	})
	return hydrated, nil
}

func (m *Manager) verifyCreateRefsInTx(ctx context.Context, prep *preparedCreate) (contract.IssueStatus, error) {
	statusRow, err := m.requireActiveStatus(ctx, prep.status)
	if err != nil {
		return contract.IssueStatus{}, err
	}
	if prep.parentID != "" {
		if _, err := m.repo.GetIssue(ctx, prep.parentID); err != nil {
			return contract.IssueStatus{}, fmt.Errorf("verify parent issue %s: %w", prep.parentID, err)
		}
	}
	if err := m.verifyLabelsInTx(ctx, prep.projectID, prep.labelIDs); err != nil {
		return contract.IssueStatus{}, err
	}
	return statusRow, nil
}

func (m *Manager) buildNewIssueInTx(
	ctx context.Context,
	input *contract.CreateIssueInput,
	prep *preparedCreate,
) (contract.Issue, error) {
	number, err := m.repo.NextIssueNumber(ctx)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("allocate issue number: %w", err)
	}
	seq, err := m.repo.NextIssueListSeq(ctx)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("allocate issue list seq: %w", err)
	}
	pos := prep.position
	if !prep.hasPosition {
		maxPos, err := m.repo.MaxIssuePositionInStatus(ctx, prep.status)
		if err != nil {
			return contract.Issue{}, fmt.Errorf("read max position for status %s: %w", prep.status, err)
		}
		pos = maxPos + positionStep
	}
	id, err := m.ids.New()
	if err != nil {
		return contract.Issue{}, fmt.Errorf("generate issue id: %w", err)
	}
	now := m.clock.Now().UTC()
	return contract.Issue{
		ID:             id.String(),
		Number:         number,
		ProjectID:      prep.projectID,
		ParentIssueID:  prep.parentID,
		Title:          prep.title,
		Description:    prep.description,
		Paths:          prep.paths,
		Status:         prep.status,
		Priority:       prep.priority,
		Position:       pos,
		Cwd:            prep.cwd,
		AssigneeKind:   prep.assigneeKind,
		AssigneeID:     prep.assigneeID,
		CreatorKind:    prep.creatorKind,
		CreatorID:      prep.creatorID,
		StartAt:        normalizeTimePtr(input.StartAt),
		DueAt:          normalizeTimePtr(input.DueAt),
		Revision:       1,
		StatusRevision: 1,
		ListSeq:        seq,
		LastActivityAt: now,
		CreatedAt:      now,
		UpdatedAt:      now,
	}, nil
}

func (m *Manager) attachCreateExtrasInTx(
	ctx context.Context,
	created *contract.Issue,
	prep *preparedCreate,
	now time.Time,
) error {
	if len(prep.files) > 0 {
		if err := m.syncIssueFilesInTx(ctx, created.ID, prep.files, now); err != nil {
			return err
		}
	}
	if len(prep.labelIDs) > 0 {
		if err := m.repo.SetIssueLabels(ctx, created.ID, prep.labelIDs); err != nil {
			return fmt.Errorf("attach initial issue labels: %w", err)
		}
	}
	return m.rebalanceColumnIfNeeded(ctx, created.Status)
}

func (m *Manager) runCreateTriggerInTx(
	ctx context.Context,
	created *contract.Issue,
	category contract.StatusCategory,
) error {
	hooks := m.executionHooks()
	if hooks == nil {
		return nil
	}
	decision := trigger.EvaluateCreate(created.Status, category, created.AssigneeKind, created.AssigneeID)
	if decision.Action != trigger.ActionEnqueue {
		return nil
	}
	if _, err := hooks.EnqueueInTx(ctx, created, decision.AgentID, decision.TriggerKind, "", false); err != nil {
		return fmt.Errorf("auto-enqueue on create: %w", err)
	}
	return nil
}

func (m *Manager) archiveIssueInTx(ctx context.Context, issueID string) (contract.Issue, error) {
	current, err := m.repo.GetIssue(ctx, issueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("load issue %s: %w", issueID, err)
	}
	if current.ArchivedAt != nil {
		return m.hydrateIssue(ctx, issueID)
	}
	now := m.clock.Now().UTC()
	seq, err := m.repo.NextIssueListSeq(ctx)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("allocate issue list seq: %w", err)
	}
	current.ArchivedAt = &now
	current.PinnedAt = nil
	current.Revision++
	current.ListSeq = seq
	current.LastActivityAt = now
	current.UpdatedAt = now
	if _, err := m.repo.UpdateIssue(ctx, &current); err != nil {
		return contract.Issue{}, fmt.Errorf("archive issue %s: %w", issueID, err)
	}
	hasRunning, err := m.cancelTasksForIssueInTx(ctx, issueID)
	if err != nil {
		return contract.Issue{}, err
	}
	act, err := m.recordActivityInTx(ctx, issueID, contract.ActorKindUser, "", contract.ActionIssueArchived, nil, now)
	if err != nil {
		return contract.Issue{}, err
	}
	hydrated, err := m.hydrateIssue(ctx, issueID)
	if err != nil {
		return contract.Issue{}, err
	}
	publishedIssue := hydrated
	publishedAct := act
	hooks := m.executionHooks()
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		if hooks != nil && !hasRunning && publishedIssue.WorktreePath != "" {
			hooks.RemoveWorktreeAfterCommit(postCtx, &publishedIssue)
		}
		m.publisher.PublishIssueUpdated(postCtx, publishedIssue.ListSeq, &publishedIssue)
		m.publisher.PublishActivityCreated(postCtx, &publishedAct)
	})
	return hydrated, nil
}

func (m *Manager) cancelTasksForIssueInTx(ctx context.Context, issueID string) (bool, error) {
	hooks := m.executionHooks()
	if hooks == nil {
		return false, nil
	}
	hasRunning, err := hooks.CancelForIssueInTx(ctx, issueID, "")
	if err != nil {
		return false, fmt.Errorf("cancel tasks on archive: %w", err)
	}
	return hasRunning, nil
}

func (m *Manager) deleteIssueInTx(ctx context.Context, issueID string) error {
	current, err := m.repo.GetIssue(ctx, issueID)
	if err != nil {
		return fmt.Errorf("load issue %s: %w", issueID, err)
	}
	if err := m.releaseAllIssueFilesInTx(ctx, issueID); err != nil {
		return err
	}
	hooks := m.executionHooks()
	var followups []func(context.Context) error
	if hooks != nil {
		followups, err = hooks.PrepareIssueDeleteInTx(ctx, issueID)
		if err != nil {
			return fmt.Errorf("prepare session delete for issue %s: %w", issueID, err)
		}
	}
	deleted, err := m.repo.DeleteIssue(ctx, issueID)
	if err != nil {
		return fmt.Errorf("delete issue %s: %w", issueID, err)
	}
	if !deleted {
		return contract.ErrIssueNotFound
	}
	seq, err := m.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq on delete: %w", err)
	}
	deletedSnapshot := current
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		runDeleteFollowups(postCtx, issueID, followups)
		if hooks != nil && deletedSnapshot.WorktreePath != "" {
			hooks.RemoveWorktreeAfterCommit(postCtx, &deletedSnapshot)
		}
		m.publisher.PublishIssueDeleted(postCtx, issueID, seq)
	})
	return nil
}

func (m *Manager) releaseAllIssueFilesInTx(ctx context.Context, issueID string) error {
	if m.files == nil {
		return nil
	}
	commentIDs, err := m.repo.ListAllCommentIDsByIssue(ctx, issueID)
	if err != nil {
		return fmt.Errorf("list comment ids for issue %s: %w", issueID, err)
	}
	if err := m.files.ReleaseOwner(ctx, "issue", issueID); err != nil {
		return fmt.Errorf("release issue files: %w", err)
	}
	for _, cid := range commentIDs {
		if err := m.files.ReleaseOwner(ctx, "issue_comment", cid); err != nil {
			return fmt.Errorf("release comment %s files: %w", cid, err)
		}
	}
	return nil
}

func runDeleteFollowups(ctx context.Context, issueID string, followups []func(context.Context) error) {
	for _, fn := range followups {
		if fn == nil {
			continue
		}
		if err := fn(ctx); err != nil {
			slog.Default().WarnContext(ctx, "issue delete followup failed", "issue_id", issueID, "error", err)
		}
	}
}

func (m *Manager) applyUpdateInTx(
	ctx context.Context,
	issueID string,
	patch *contract.UpdateIssuePatch,
	prep *preparedUpdate,
) (contract.Issue, error) {
	current, err := m.repo.GetIssue(ctx, issueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("load issue %s: %w", issueID, err)
	}
	if current.ArchivedAt != nil {
		return contract.Issue{}, contract.ErrIssueArchived
	}
	if patch.ExpectedRevision != nil && *patch.ExpectedRevision != current.Revision {
		return contract.Issue{}, contract.ErrIssueConflict
	}

	prevProjectID := current.ProjectID
	prevStatus := current.Status
	prevAssigneeKind := current.AssigneeKind
	prevAssigneeID := current.AssigneeID

	nextStatusRow, err := m.applyFieldsToIssueInTx(ctx, &current, patch, prep)
	if err != nil {
		return contract.Issue{}, err
	}
	statusChanged := prevStatus != current.Status
	assigneeChanged := prevAssigneeKind != current.AssigneeKind || prevAssigneeID != current.AssigneeID

	now := m.clock.Now().UTC()
	applyPinnedPatch(&current, patch.Pinned, now)
	seq, err := m.repo.NextIssueListSeq(ctx)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("allocate issue list seq: %w", err)
	}
	current.Revision++
	if statusChanged {
		current.StatusRevision++
	}
	current.ListSeq = seq
	current.LastActivityAt = now
	current.UpdatedAt = now

	if _, err := m.repo.UpdateIssue(ctx, &current); err != nil {
		return contract.Issue{}, fmt.Errorf("update issue %s: %w", issueID, err)
	}
	if err := m.syncUpdateAttachmentsAndOrderInTx(ctx, &current, prevProjectID, statusChanged, patch, prep, now); err != nil {
		return contract.Issue{}, err
	}

	activities, err := m.recordUpdateActivitiesInTx(ctx, &current, patch, prevStatus, prevAssigneeKind, prevAssigneeID, now)
	if err != nil {
		return contract.Issue{}, err
	}
	if err := m.runUpdateTriggersInTx(ctx, &current, nextStatusRow.Category, prevStatus, prevAssigneeKind, prevAssigneeID, assigneeChanged, patch.CallerTaskID); err != nil {
		return contract.Issue{}, err
	}

	hydrated, err := m.hydrateIssue(ctx, issueID)
	if err != nil {
		return contract.Issue{}, err
	}
	publishedIssue := hydrated
	publishedActs := slices.Clone(activities)
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		m.publisher.PublishIssueUpdated(postCtx, publishedIssue.ListSeq, &publishedIssue)
		for i := range publishedActs {
			m.publisher.PublishActivityCreated(postCtx, &publishedActs[i])
		}
	})
	return hydrated, nil
}

func applyPinnedPatch(current *contract.Issue, pinned *bool, now time.Time) {
	if pinned == nil {
		return
	}
	if !*pinned {
		current.PinnedAt = nil
		return
	}
	if current.PinnedAt == nil {
		pinnedAt := now
		current.PinnedAt = &pinnedAt
	}
}

func (m *Manager) syncUpdateAttachmentsAndOrderInTx(
	ctx context.Context,
	current *contract.Issue,
	prevProjectID string,
	statusChanged bool,
	patch *contract.UpdateIssuePatch,
	prep *preparedUpdate,
	now time.Time,
) error {
	if prep.hasFiles {
		if err := m.syncIssueFilesInTx(ctx, current.ID, prep.files, now); err != nil {
			return err
		}
	}
	if err := m.syncLabelsOnUpdateInTx(ctx, current.ID, prevProjectID, current.ProjectID, prep); err != nil {
		return err
	}
	if statusChanged || patch.Position != nil {
		if err := m.rebalanceColumnIfNeeded(ctx, current.Status); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) syncLabelsOnUpdateInTx(
	ctx context.Context,
	issueID, prevProjectID, nextProjectID string,
	prep *preparedUpdate,
) error {
	if prep.hasLabels {
		if err := m.verifyLabelsInTx(ctx, nextProjectID, prep.labelIDs); err != nil {
			return err
		}
		if err := m.repo.SetIssueLabels(ctx, issueID, prep.labelIDs); err != nil {
			return fmt.Errorf("set issue labels: %w", err)
		}
		return nil
	}
	if prevProjectID == nextProjectID {
		return nil
	}
	existingLabels, err := m.repo.ListIssueLabels(ctx, issueID)
	if err != nil {
		return fmt.Errorf("list labels on project move: %w", err)
	}
	kept := make([]string, 0, len(existingLabels))
	for i := range existingLabels {
		lbl := &existingLabels[i]
		if lbl.ProjectID == "" || lbl.ProjectID == nextProjectID {
			kept = append(kept, lbl.ID)
		}
	}
	if len(kept) == len(existingLabels) {
		return nil
	}
	if err := m.repo.SetIssueLabels(ctx, issueID, kept); err != nil {
		return fmt.Errorf("prune cross-project labels: %w", err)
	}
	return nil
}

func (m *Manager) applyFieldsToIssueInTx(
	ctx context.Context,
	current *contract.Issue,
	patch *contract.UpdateIssuePatch,
	prep *preparedUpdate,
) (contract.IssueStatus, error) {
	if err := m.applyHierarchyFieldsInTx(ctx, current, patch, prep); err != nil {
		return contract.IssueStatus{}, err
	}
	applyScalarUpdateFields(current, patch, prep)
	applyScheduleAndAssigneeFields(current, patch, prep)
	return m.applyStatusFieldInTx(ctx, current, patch)
}

func (m *Manager) applyHierarchyFieldsInTx(
	ctx context.Context,
	current *contract.Issue,
	patch *contract.UpdateIssuePatch,
	prep *preparedUpdate,
) error {
	if patch.ClearProject {
		current.ProjectID = ""
	} else if prep.hasProject {
		current.ProjectID = prep.projectID
	}
	if patch.ClearParent {
		current.ParentIssueID = ""
		return nil
	}
	if patch.ParentIssueID != nil {
		parentID := strings.TrimSpace(*patch.ParentIssueID)
		if err := m.verifyParentNoCycleInTx(ctx, current.ID, parentID); err != nil {
			return err
		}
		current.ParentIssueID = parentID
	}
	return nil
}

func applyScalarUpdateFields(current *contract.Issue, patch *contract.UpdateIssuePatch, prep *preparedUpdate) {
	if prep.hasTitle {
		current.Title = prep.title
	}
	if prep.hasDescription {
		current.Description = prep.description
	}
	if prep.hasPaths {
		current.Paths = prep.paths
	}
	if prep.hasPriority {
		current.Priority = prep.priority
	}
	if prep.hasCwd {
		current.Cwd = prep.cwd
	}
	if patch.Position != nil {
		current.Position = *patch.Position
	}
}

func applyScheduleAndAssigneeFields(current *contract.Issue, patch *contract.UpdateIssuePatch, prep *preparedUpdate) {
	if patch.ClearAssignee {
		current.AssigneeKind = ""
		current.AssigneeID = ""
	} else if prep.hasAssignee {
		current.AssigneeKind = prep.assigneeKind
		current.AssigneeID = prep.assigneeID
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
}

func (m *Manager) applyStatusFieldInTx(
	ctx context.Context,
	current *contract.Issue,
	patch *contract.UpdateIssuePatch,
) (contract.IssueStatus, error) {
	if patch.Status == nil {
		statusRow, err := m.repo.GetStatus(ctx, current.Status)
		if err != nil {
			return contract.IssueStatus{}, fmt.Errorf("load issue status %s: %w", current.Status, err)
		}
		return statusRow, nil
	}
	targetStatus := strings.TrimSpace(*patch.Status)
	statusRow, err := m.requireActiveStatus(ctx, targetStatus)
	if err != nil {
		return contract.IssueStatus{}, err
	}
	if targetStatus != current.Status && patch.Position == nil {
		maxPos, err := m.repo.MaxIssuePositionInStatus(ctx, targetStatus)
		if err != nil {
			return contract.IssueStatus{}, fmt.Errorf("read max position for status %s: %w", targetStatus, err)
		}
		current.Position = maxPos + positionStep
	}
	current.Status = targetStatus
	return statusRow, nil
}

func (m *Manager) runUpdateTriggersInTx(
	ctx context.Context,
	current *contract.Issue,
	nextCategory contract.StatusCategory,
	prevStatus string,
	prevAssigneeKind contract.AssigneeKind,
	prevAssigneeID string,
	assigneeChanged bool,
	callerTaskID string,
) error {
	hooks := m.executionHooks()
	if hooks == nil {
		return nil
	}
	decision := trigger.EvaluateUpdate(&trigger.UpdateInput{
		PrevStatus:       prevStatus,
		NextStatus:       current.Status,
		NextCategory:     nextCategory,
		PrevAssigneeKind: prevAssigneeKind,
		PrevAssigneeID:   prevAssigneeID,
		NextAssigneeKind: current.AssigneeKind,
		NextAssigneeID:   current.AssigneeID,
	})
	switch decision.Action {
	case trigger.ActionCancel:
		if _, err := hooks.CancelForIssueInTx(ctx, current.ID, callerTaskID); err != nil {
			return fmt.Errorf("cancel tasks on issue update: %w", err)
		}
	case trigger.ActionEnqueue:
		if assigneeChanged && prevAssigneeKind == contract.AssigneeKindAgent && prevAssigneeID != "" && prevAssigneeID != decision.AgentID {
			if _, err := hooks.CancelForIssueInTx(ctx, current.ID, callerTaskID); err != nil {
				return fmt.Errorf("cancel previous assignee tasks: %w", err)
			}
		}
		if _, err := hooks.EnqueueInTx(ctx, current, decision.AgentID, decision.TriggerKind, "", false); err != nil {
			return fmt.Errorf("auto-enqueue on issue update: %w", err)
		}
	case trigger.ActionNone:
	}
	return nil
}

func (m *Manager) recordUpdateActivitiesInTx(
	ctx context.Context,
	current *contract.Issue,
	patch *contract.UpdateIssuePatch,
	prevStatus string,
	prevAssigneeKind contract.AssigneeKind,
	prevAssigneeID string,
	now time.Time,
) ([]contract.IssueActivity, error) {
	actorKind := patch.ActorKind
	if actorKind == "" {
		actorKind = contract.ActorKindUser
	}
	var out []contract.IssueActivity
	if prevStatus != current.Status {
		act, err := m.recordActivityInTx(ctx, current.ID, actorKind, patch.ActorID, contract.ActionStatusChanged, map[string]any{
			"from": prevStatus, "to": current.Status,
		}, now)
		if err != nil {
			return nil, err
		}
		out = append(out, act)
	}
	if prevAssigneeKind != current.AssigneeKind || prevAssigneeID != current.AssigneeID {
		act, err := m.recordActivityInTx(ctx, current.ID, actorKind, patch.ActorID, contract.ActionAssigneeChanged, map[string]any{
			"from_kind": prevAssigneeKind, "from_id": prevAssigneeID,
			"to_kind": current.AssigneeKind, "to_id": current.AssigneeID,
		}, now)
		if err != nil {
			return nil, err
		}
		out = append(out, act)
	}
	if len(out) == 0 {
		act, err := m.recordActivityInTx(ctx, current.ID, actorKind, patch.ActorID, contract.ActionIssueUpdated, nil, now)
		if err != nil {
			return nil, err
		}
		out = append(out, act)
	}
	return out, nil
}

func (m *Manager) syncIssueFilesInTx(ctx context.Context, issueID string, files []contract.FileRef, now time.Time) error {
	if err := m.repo.ReplaceIssueFiles(ctx, issueID, files, now); err != nil {
		return fmt.Errorf("replace issue file rows: %w", err)
	}
	if m.files == nil {
		return nil
	}
	ids := make([]string, 0, len(files))
	for _, f := range files {
		ids = append(ids, f.ID)
	}
	if err := m.files.ReplaceOwnerFiles(ctx, "issue", issueID, ids); err != nil {
		return fmt.Errorf("retain issue files in filestore: %w", err)
	}
	return nil
}

func (m *Manager) rebalanceColumnIfNeeded(ctx context.Context, status string) error {
	rows, err := m.repo.ListIssuePositionsInStatus(ctx, status)
	if err != nil {
		return fmt.Errorf("list issue positions for status %s: %w", status, err)
	}
	if len(rows) < 2 {
		return nil
	}
	needsRebalance := false
	for i := 1; i < len(rows); i++ {
		if math.Abs(rows[i].Position-rows[i-1].Position) < minPositionGap {
			needsRebalance = true
			break
		}
	}
	if !needsRebalance {
		return nil
	}
	for i, row := range rows {
		if err := m.repo.UpdateIssuePosition(ctx, row.ID, float64(i+1)*positionStep); err != nil {
			return fmt.Errorf("rebalance issue %s position: %w", row.ID, err)
		}
	}
	return nil
}

func (m *Manager) recordActivityInTx(
	ctx context.Context,
	issueID string,
	actorKind contract.ActorKind,
	actorID string,
	action string,
	details map[string]any,
	now time.Time,
) (contract.IssueActivity, error) {
	id, err := m.ids.New()
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("generate activity id: %w", err)
	}
	encoded := "{}"
	if len(details) > 0 {
		raw, err := json.Marshal(details)
		if err != nil {
			return contract.IssueActivity{}, fmt.Errorf("encode activity details: %w", err)
		}
		encoded = string(raw)
	}
	act, err := m.repo.CreateActivity(ctx, &contract.IssueActivity{
		ID:        id.String(),
		IssueID:   issueID,
		ActorKind: actorKind,
		ActorID:   actorID,
		Action:    action,
		Details:   encoded,
		CreatedAt: now,
	})
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("create issue activity: %w", err)
	}
	return act, nil
}
