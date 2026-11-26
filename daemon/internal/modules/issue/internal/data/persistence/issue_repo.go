package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/label"
)

// IssueRepo implements board.Repository and label.Repository over SQLite.
type IssueRepo struct {
	store store.Store
}

var (
	_ board.Repository = (*IssueRepo)(nil)
	_ label.Repository = (*IssueRepo)(nil)
)

// NewIssueRepo constructs a SQLite-backed issue and label repository.
func NewIssueRepo(storage store.Store) *IssueRepo {
	return &IssueRepo{store: storage}
}

// NextIssueNumber allocates the next monotonic workspace issue number.
func (r *IssueRepo) NextIssueNumber(ctx context.Context) (int64, error) {
	n, err := r.queries(ctx).NextIssueNumber(ctx)
	if err != nil {
		return 0, fmt.Errorf("allocate next issue number: %w", err)
	}
	return n, nil
}

// NextIssueListSeq increments and returns the global issue list sequence number.
func (r *IssueRepo) NextIssueListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).NextIssueListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("allocate next issue list seq: %w", err)
	}
	return seq, nil
}

// CurrentIssueListSeq returns the current global issue list sequence number.
func (r *IssueRepo) CurrentIssueListSeq(ctx context.Context) (int64, error) {
	seq, err := r.queries(ctx).CurrentIssueListSeq(ctx)
	if err != nil {
		return 0, fmt.Errorf("read current issue list seq: %w", err)
	}
	return seq, nil
}

// ListStatuses returns issue statuses ordered by position.
func (r *IssueRepo) ListStatuses(ctx context.Context, includeArchived bool) ([]contract.IssueStatus, error) {
	rows, err := r.queries(ctx).ListIssueStatuses(ctx, boolInt(includeArchived))
	if err != nil {
		return nil, fmt.Errorf("list issue statuses: %w", err)
	}
	out := make([]contract.IssueStatus, 0, len(rows))
	for i := range rows {
		out = append(out, statusFromRow(&rows[i]))
	}
	return out, nil
}

// GetStatus loads a single issue status by key.
func (r *IssueRepo) GetStatus(ctx context.Context, key string) (contract.IssueStatus, error) {
	row, err := r.queries(ctx).GetIssueStatus(ctx, key)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueStatus{}, contract.ErrInvalidIssueStatus
	}
	if err != nil {
		return contract.IssueStatus{}, fmt.Errorf("get issue status %s: %w", key, err)
	}
	return statusFromRow(&row), nil
}

// CreateIssue inserts a new issue row.
func (r *IssueRepo) CreateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error) {
	pathsJSON, err := encodeJSON(item.Paths)
	if err != nil {
		return contract.Issue{}, err
	}
	row, err := r.queries(ctx).CreateIssue(ctx, CreateIssueParams{
		ID:                  item.ID,
		Number:              item.Number,
		ProjectID:           nullString(item.ProjectID),
		ParentIssueID:       nullString(item.ParentIssueID),
		Title:               item.Title,
		Description:         item.Description,
		Paths:               pathsJSON,
		Status:              item.Status,
		Priority:            string(item.Priority),
		Position:            item.Position,
		Cwd:                 item.Cwd,
		AssigneeKind:        nullString(string(item.AssigneeKind)),
		AssigneeID:          nullString(item.AssigneeID),
		CreatorKind:         string(item.CreatorKind),
		CreatorID:           item.CreatorID,
		ActiveTaskID:        nullString(item.ActiveTaskID),
		PendingInteractions: int64(item.PendingInteractions),
		WorktreePath:        item.WorktreePath,
		BranchName:          item.BranchName,
		StartAt:             nullTime(item.StartAt),
		DueAt:               nullTime(item.DueAt),
		ArchivedAt:          nullTime(item.ArchivedAt),
		PinnedAt:            nullTime(item.PinnedAt),
		Revision:            item.Revision,
		StatusRevision:      item.StatusRevision,
		ListSeq:             item.ListSeq,
		LastActivityAt:      item.LastActivityAt.UTC().UnixMilli(),
		CreatedAt:           item.CreatedAt.UTC().UnixMilli(),
		UpdatedAt:           item.UpdatedAt.UTC().UnixMilli(),
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("insert issue row: %w", err)
	}
	return issueFromRow(&row)
}

// GetIssue loads a single issue row by ID.
func (r *IssueRepo) GetIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	row, err := r.queries(ctx).GetIssue(ctx, issueID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	if err != nil {
		return contract.Issue{}, fmt.Errorf("get issue row %s: %w", issueID, err)
	}
	return issueFromRow(&row)
}

// ListIssues returns issues matching filter.
func (r *IssueRepo) ListIssues(ctx context.Context, filter *contract.IssueFilter) ([]contract.Issue, error) {
	params := ListIssuesParams{
		IncludeArchived: boolInt(filter.IncludeArchived),
		FilterProject:   int64(0),
		FilterParent:    int64(0),
		FilterStatus:    int64(0),
		FilterPriority:  int64(0),
		FilterAssignee:  int64(0),
	}
	if filter.ProjectID != nil {
		params.FilterProject = int64(1)
		params.ProjectID = nullString(*filter.ProjectID)
	}
	if filter.ParentIssueID != nil {
		params.FilterParent = int64(1)
		params.ParentIssueID = nullString(*filter.ParentIssueID)
	}
	if filter.Status != nil {
		params.FilterStatus = int64(1)
		params.Status = *filter.Status
	}
	if filter.Priority != nil {
		params.FilterPriority = int64(1)
		params.Priority = string(*filter.Priority)
	}
	if filter.AssigneeID != nil {
		params.FilterAssignee = int64(1)
		params.AssigneeID = nullString(*filter.AssigneeID)
	}
	rows, err := r.queries(ctx).ListIssues(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("list issue rows: %w", err)
	}
	return issuesFromRows(rows)
}

// ListIssuesAfterSeq returns issues modified after afterSeq.
func (r *IssueRepo) ListIssuesAfterSeq(ctx context.Context, afterSeq int64) ([]contract.Issue, error) {
	rows, err := r.queries(ctx).ListIssuesAfterSeq(ctx, afterSeq)
	if err != nil {
		return nil, fmt.Errorf("list issue rows after seq %d: %w", afterSeq, err)
	}
	return issuesFromRows(rows)
}

// ListSubIssues returns active child issues of parentIssueID.
func (r *IssueRepo) ListSubIssues(ctx context.Context, parentIssueID string) ([]contract.Issue, error) {
	rows, err := r.queries(ctx).ListSubIssues(ctx, nullString(parentIssueID))
	if err != nil {
		return nil, fmt.Errorf("list sub issues for %s: %w", parentIssueID, err)
	}
	return issuesFromRows(rows)
}

// ListIssuesByProject returns all issues linked to projectID.
func (r *IssueRepo) ListIssuesByProject(ctx context.Context, projectID string) ([]contract.Issue, error) {
	rows, err := r.queries(ctx).ListIssuesByProject(ctx, nullString(projectID))
	if err != nil {
		return nil, fmt.Errorf("list issues by project %s: %w", projectID, err)
	}
	return issuesFromRows(rows)
}

// MaxIssuePositionInStatus returns the maximum position among active issues in a status column.
func (r *IssueRepo) MaxIssuePositionInStatus(ctx context.Context, status string) (float64, error) {
	raw, err := r.queries(ctx).MaxIssuePositionInStatus(ctx, status)
	if err != nil {
		return 0, fmt.Errorf("max issue position in %s: %w", status, err)
	}
	switch v := raw.(type) {
	case float64:
		return v, nil
	case int64:
		return float64(v), nil
	case nil:
		return 0, nil
	default:
		return 0, fmt.Errorf("unexpected max issue position type %T", raw)
	}
}

// ListIssuePositionsInStatus returns ordered (id, position) pairs for active issues in status.
func (r *IssueRepo) ListIssuePositionsInStatus(ctx context.Context, status string) ([]board.PositionRow, error) {
	rows, err := r.queries(ctx).ListIssueIDsInStatus(ctx, status)
	if err != nil {
		return nil, fmt.Errorf("list issue positions in %s: %w", status, err)
	}
	out := make([]board.PositionRow, 0, len(rows))
	for i := range rows {
		out = append(out, board.PositionRow{ID: rows[i].ID, Position: rows[i].Position})
	}
	return out, nil
}

// UpdateIssuePosition updates only an issue's column ordering position.
func (r *IssueRepo) UpdateIssuePosition(ctx context.Context, issueID string, position float64) error {
	if err := r.queries(ctx).UpdateIssuePosition(ctx, UpdateIssuePositionParams{
		Position: position,
		ID:       issueID,
	}); err != nil {
		return fmt.Errorf("update issue position %s: %w", issueID, err)
	}
	return nil
}

// UpdateIssue persists a full issue row update.
func (r *IssueRepo) UpdateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error) {
	pathsJSON, err := encodeJSON(item.Paths)
	if err != nil {
		return contract.Issue{}, err
	}
	row, err := r.queries(ctx).UpdateIssue(ctx, UpdateIssueParams{
		ProjectID:           nullString(item.ProjectID),
		ParentIssueID:       nullString(item.ParentIssueID),
		Title:               item.Title,
		Description:         item.Description,
		Paths:               pathsJSON,
		Status:              item.Status,
		Priority:            string(item.Priority),
		Position:            item.Position,
		Cwd:                 item.Cwd,
		AssigneeKind:        nullString(string(item.AssigneeKind)),
		AssigneeID:          nullString(item.AssigneeID),
		ActiveTaskID:        nullString(item.ActiveTaskID),
		PendingInteractions: int64(item.PendingInteractions),
		WorktreePath:        item.WorktreePath,
		BranchName:          item.BranchName,
		StartAt:             nullTime(item.StartAt),
		DueAt:               nullTime(item.DueAt),
		ArchivedAt:          nullTime(item.ArchivedAt),
		PinnedAt:            nullTime(item.PinnedAt),
		Revision:            item.Revision,
		StatusRevision:      item.StatusRevision,
		ListSeq:             item.ListSeq,
		LastActivityAt:      item.LastActivityAt.UTC().UnixMilli(),
		UpdatedAt:           item.UpdatedAt.UTC().UnixMilli(),
		ID:                  item.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	if err != nil {
		return contract.Issue{}, fmt.Errorf("update issue row %s: %w", item.ID, err)
	}
	return issueFromRow(&row)
}

// DetachIssueFromProject clears project_id and advances list_seq for a detached issue.
func (r *IssueRepo) DetachIssueFromProject(ctx context.Context, issueID string, listSeq int64, updatedAt time.Time) error {
	if err := r.queries(ctx).DetachIssuesFromProject(ctx, DetachIssuesFromProjectParams{
		ListSeq:   listSeq,
		UpdatedAt: updatedAt.UTC().UnixMilli(),
		ID:        issueID,
	}); err != nil {
		return fmt.Errorf("detach issue %s from project: %w", issueID, err)
	}
	return nil
}

// DeleteIssue removes an issue row and returns whether a row was deleted.
func (r *IssueRepo) DeleteIssue(ctx context.Context, issueID string) (bool, error) {
	n, err := r.queries(ctx).DeleteIssue(ctx, issueID)
	if err != nil {
		return false, fmt.Errorf("delete issue row %s: %w", issueID, err)
	}
	return n > 0, nil
}

// GetProjectIssueStatsRows returns grouped issue counts per project and status category.
func (r *IssueRepo) GetProjectIssueStatsRows(ctx context.Context) ([]board.ProjectStatRow, error) {
	rows, err := r.queries(ctx).GetProjectIssueStatsRows(ctx)
	if err != nil {
		return nil, fmt.Errorf("query project issue stats: %w", err)
	}
	out := make([]board.ProjectStatRow, 0, len(rows))
	for i := range rows {
		active := 0
		if rows[i].ActiveCnt.Valid {
			active = int(rows[i].ActiveCnt.Float64)
		}
		out = append(out, board.ProjectStatRow{
			ProjectID:   rows[i].ProjectID.String,
			Category:    contract.StatusCategory(rows[i].Category),
			Count:       int(rows[i].Cnt),
			ActiveTasks: active,
		})
	}
	return out, nil
}

// ListIssueFiles returns ordered file attachments for one issue.
func (r *IssueRepo) ListIssueFiles(ctx context.Context, issueID string) ([]contract.FileRef, error) {
	rows, err := r.queries(ctx).ListIssueFiles(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list issue files %s: %w", issueID, err)
	}
	out := make([]contract.FileRef, 0, len(rows))
	for i := range rows {
		out = append(out, issueFileFromRow(&rows[i]))
	}
	return out, nil
}

// ListAllIssueFiles returns all issue file attachments grouped by issue ID.
func (r *IssueRepo) ListAllIssueFiles(ctx context.Context) (map[string][]contract.FileRef, error) {
	rows, err := r.queries(ctx).ListAllIssueFiles(ctx)
	if err != nil {
		return nil, fmt.Errorf("list all issue files: %w", err)
	}
	out := make(map[string][]contract.FileRef)
	for i := range rows {
		out[rows[i].IssueID] = append(out[rows[i].IssueID], issueFileFromRow(&rows[i]))
	}
	return out, nil
}

// ReplaceIssueFiles replaces all file rows attached to an issue.
func (r *IssueRepo) ReplaceIssueFiles(ctx context.Context, issueID string, files []contract.FileRef, createdAt time.Time) error {
	q := r.queries(ctx)
	if err := q.DeleteIssueFiles(ctx, issueID); err != nil {
		return fmt.Errorf("clear issue files %s: %w", issueID, err)
	}
	ts := createdAt.UTC().UnixMilli()
	for idx, f := range files {
		if err := q.ReplaceIssueFile(ctx, ReplaceIssueFileParams{
			IssueID:   issueID,
			FileID:    f.ID,
			Name:      f.Name,
			MimeType:  f.MimeType,
			Size:      f.Size,
			Position:  int64(idx),
			CreatedAt: ts,
		}); err != nil {
			return fmt.Errorf("insert issue file %s: %w", f.ID, err)
		}
	}
	return nil
}

// ListLabels returns global labels plus project-scoped labels when projectID is provided.
func (r *IssueRepo) ListLabels(ctx context.Context, projectID *string) ([]contract.IssueLabel, error) {
	params := ListLabelsParams{FilterProject: int64(0)}
	if projectID != nil && *projectID != "" {
		params.FilterProject = int64(1)
		params.ProjectID = nullString(*projectID)
	}
	rows, err := r.queries(ctx).ListLabels(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("list issue labels: %w", err)
	}
	out := make([]contract.IssueLabel, 0, len(rows))
	for i := range rows {
		out = append(out, labelFromRow(&rows[i]))
	}
	return out, nil
}

// GetLabel loads one label by ID.
func (r *IssueRepo) GetLabel(ctx context.Context, labelID string) (contract.IssueLabel, error) {
	row, err := r.queries(ctx).GetLabel(ctx, labelID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueLabel{}, contract.ErrIssueLabelNotFound
	}
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("get label %s: %w", labelID, err)
	}
	return labelFromRow(&row), nil
}

// CreateLabel inserts a new label row.
func (r *IssueRepo) CreateLabel(ctx context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	row, err := r.queries(ctx).CreateLabel(ctx, CreateLabelParams{
		ID:          item.ID,
		ProjectID:   nullString(item.ProjectID),
		Name:        item.Name,
		Color:       item.Color,
		Description: item.Description,
		CreatedAt:   item.CreatedAt.UTC().UnixMilli(),
		UpdatedAt:   item.UpdatedAt.UTC().UnixMilli(),
	})
	if isUniqueConstraintErr(err) {
		return contract.IssueLabel{}, contract.ErrIssueLabelNameUsed
	}
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("insert label row: %w", err)
	}
	return labelFromRow(&row), nil
}

// UpdateLabel updates a label row.
func (r *IssueRepo) UpdateLabel(ctx context.Context, item *contract.IssueLabel) (contract.IssueLabel, error) {
	row, err := r.queries(ctx).UpdateLabel(ctx, UpdateLabelParams{
		Name:        item.Name,
		Color:       item.Color,
		Description: item.Description,
		UpdatedAt:   item.UpdatedAt.UTC().UnixMilli(),
		ID:          item.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueLabel{}, contract.ErrIssueLabelNotFound
	}
	if isUniqueConstraintErr(err) {
		return contract.IssueLabel{}, contract.ErrIssueLabelNameUsed
	}
	if err != nil {
		return contract.IssueLabel{}, fmt.Errorf("update label row %s: %w", item.ID, err)
	}
	return labelFromRow(&row), nil
}

// DeleteLabel deletes a label row and returns whether it existed.
func (r *IssueRepo) DeleteLabel(ctx context.Context, labelID string) (bool, error) {
	n, err := r.queries(ctx).DeleteLabel(ctx, labelID)
	if err != nil {
		return false, fmt.Errorf("delete label row %s: %w", labelID, err)
	}
	return n > 0, nil
}

// DeleteProjectLabels removes all labels scoped to projectID.
func (r *IssueRepo) DeleteProjectLabels(ctx context.Context, projectID string) error {
	if err := r.queries(ctx).DeleteProjectLabels(ctx, nullString(projectID)); err != nil {
		return fmt.Errorf("delete project labels %s: %w", projectID, err)
	}
	return nil
}

// ListIssueLabels returns labels attached to one issue.
func (r *IssueRepo) ListIssueLabels(ctx context.Context, issueID string) ([]contract.IssueLabel, error) {
	rows, err := r.queries(ctx).ListIssueLabels(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list labels for issue %s: %w", issueID, err)
	}
	out := make([]contract.IssueLabel, 0, len(rows))
	for i := range rows {
		out = append(out, labelFromRow(&rows[i]))
	}
	return out, nil
}

// ListAllIssueLabels returns all issue label assignments grouped by issue ID.
func (r *IssueRepo) ListAllIssueLabels(ctx context.Context) (map[string][]contract.IssueLabel, error) {
	rows, err := r.queries(ctx).ListAllIssueLabels(ctx)
	if err != nil {
		return nil, fmt.Errorf("list all issue labels: %w", err)
	}
	out := make(map[string][]contract.IssueLabel)
	for i := range rows {
		out[rows[i].IssueID] = append(out[rows[i].IssueID], contract.IssueLabel{
			ID:          rows[i].ID,
			ProjectID:   rows[i].ProjectID.String,
			Name:        rows[i].Name,
			Color:       rows[i].Color,
			Description: rows[i].Description,
			CreatedAt:   instant(rows[i].CreatedAt),
			UpdatedAt:   instant(rows[i].UpdatedAt),
		})
	}
	return out, nil
}

// SetIssueLabels replaces the label IDs attached to an issue.
func (r *IssueRepo) SetIssueLabels(ctx context.Context, issueID string, labelIDs []string) error {
	q := r.queries(ctx)
	if err := q.ClearIssueLabels(ctx, issueID); err != nil {
		return fmt.Errorf("clear issue labels %s: %w", issueID, err)
	}
	for _, labelID := range labelIDs {
		if err := q.AttachIssueLabel(ctx, AttachIssueLabelParams{
			IssueID: issueID,
			LabelID: labelID,
		}); err != nil {
			return fmt.Errorf("attach label %s to issue %s: %w", labelID, issueID, err)
		}
	}
	return nil
}

// ListAllCommentIDsByIssue returns all comment IDs belonging to issueID.
func (r *IssueRepo) ListAllCommentIDsByIssue(ctx context.Context, issueID string) ([]string, error) {
	ids, err := r.queries(ctx).ListAllCommentIDsByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list comment ids for issue %s: %w", issueID, err)
	}
	return ids, nil
}

// CreateActivity inserts an audit activity record for an issue.
func (r *IssueRepo) CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	row, err := r.queries(ctx).CreateActivity(ctx, CreateActivityParams{
		ID:        item.ID,
		IssueID:   item.IssueID,
		ActorKind: string(item.ActorKind),
		ActorID:   item.ActorID,
		Action:    item.Action,
		Details:   item.Details,
		CreatedAt: item.CreatedAt.UTC().UnixMilli(),
	})
	if err != nil {
		return contract.IssueActivity{}, fmt.Errorf("insert issue activity: %w", err)
	}
	return activityFromRow(&row), nil
}

func (r *IssueRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}
