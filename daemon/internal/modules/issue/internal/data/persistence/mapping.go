package persistence

import (
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

func statusFromRow(row *IssueStatus) contract.IssueStatus {
	return contract.IssueStatus{
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Category:    contract.StatusCategory(row.Category),
		Color:       row.Color,
		Icon:        row.Icon,
		IsSystem:    row.IsSystem != 0,
		Position:    row.Position,
		ArchivedAt:  timePtr(row.ArchivedAt),
	}
}

func labelFromRow(row *IssueLabel) contract.IssueLabel {
	return contract.IssueLabel{
		ID:          row.ID,
		ProjectID:   row.ProjectID.String,
		Name:        row.Name,
		Color:       row.Color,
		Description: row.Description,
		CreatedAt:   instant(row.CreatedAt),
		UpdatedAt:   instant(row.UpdatedAt),
	}
}

func issueFromRow(row *Issue) (contract.Issue, error) {
	paths, err := decodeJSON[contract.PathRef](row.Paths)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("decode issue %s paths: %w", row.ID, err)
	}
	return contract.Issue{
		ID:                  row.ID,
		Number:              row.Number,
		ProjectID:           row.ProjectID.String,
		ParentIssueID:       row.ParentIssueID.String,
		Title:               row.Title,
		Description:         row.Description,
		Paths:               paths,
		Status:              row.Status,
		Priority:            contract.Priority(row.Priority),
		Position:            row.Position,
		Cwd:                 row.Cwd,
		AssigneeKind:        contract.AssigneeKind(row.AssigneeKind.String),
		AssigneeID:          row.AssigneeID.String,
		CreatorKind:         contract.ActorKind(row.CreatorKind),
		CreatorID:           row.CreatorID,
		ActiveTaskID:        row.ActiveTaskID.String,
		PendingInteractions: int(row.PendingInteractions),
		WorktreePath:        row.WorktreePath,
		BranchName:          row.BranchName,
		StartAt:             timePtr(row.StartAt),
		DueAt:               timePtr(row.DueAt),
		ArchivedAt:          timePtr(row.ArchivedAt),
		PinnedAt:            timePtr(row.PinnedAt),
		Revision:            row.Revision,
		StatusRevision:      row.StatusRevision,
		ListSeq:             row.ListSeq,
		LastActivityAt:      instant(row.LastActivityAt),
		CreatedAt:           instant(row.CreatedAt),
		UpdatedAt:           instant(row.UpdatedAt),
	}, nil
}

func issuesFromRows(rows []Issue) ([]contract.Issue, error) {
	out := make([]contract.Issue, 0, len(rows))
	for i := range rows {
		item, err := issueFromRow(&rows[i])
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}

func issueFileFromRow(row *IssueFile) contract.FileRef {
	return contract.FileRef{
		ID:       row.FileID,
		Name:     row.Name,
		MimeType: row.MimeType,
		Size:     row.Size,
	}
}

func commentFileFromRow(row *IssueCommentFile) contract.FileRef {
	return contract.FileRef{
		ID:       row.FileID,
		Name:     row.Name,
		MimeType: row.MimeType,
		Size:     row.Size,
	}
}

func commentFromRow(row *IssueComment) (contract.IssueComment, error) {
	paths, err := decodeJSON[contract.PathRef](row.Paths)
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("decode comment %s paths: %w", row.ID, err)
	}
	return contract.IssueComment{
		ID:           row.ID,
		IssueID:      row.IssueID,
		ParentID:     row.ParentID.String,
		AuthorKind:   contract.ActorKind(row.AuthorKind),
		AuthorID:     row.AuthorID,
		SourceTaskID: row.SourceTaskID.String,
		Content:      row.Content,
		Paths:        paths,
		ResolvedAt:   timePtr(row.ResolvedAt),
		DeletedAt:    timePtr(row.DeletedAt),
		Revision:     row.Revision,
		CreatedAt:    instant(row.CreatedAt),
		UpdatedAt:    instant(row.UpdatedAt),
	}, nil
}

func activityFromRow(row *IssueActivity) contract.IssueActivity {
	return contract.IssueActivity{
		ID:        row.ID,
		IssueID:   row.IssueID,
		ActorKind: contract.ActorKind(row.ActorKind),
		ActorID:   row.ActorID,
		Action:    row.Action,
		Details:   row.Details,
		CreatedAt: instant(row.CreatedAt),
	}
}

func taskFromRow(row *IssueTask) (contract.IssueTask, error) {
	coalesced, err := decodeJSON[string](row.CoalescedCommentIds)
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("decode task %s coalesced comments: %w", row.ID, err)
	}
	return contract.IssueTask{
		ID:                  row.ID,
		IssueID:             row.IssueID,
		AgentID:             row.AgentID,
		SessionID:           row.SessionID.String,
		TurnID:              row.TurnID.String,
		StartSeq:            row.StartSeq,
		Status:              contract.TaskStatus(row.Status),
		TriggerKind:         contract.TriggerKind(row.TriggerKind),
		TriggerCommentID:    row.TriggerCommentID.String,
		CoalescedCommentIDs: coalesced,
		ForceFreshSession:   row.ForceFreshSession != 0,
		StatusOwnedRevision: row.StatusOwnedRevision,
		Cwd:                 row.Cwd,
		WorktreePath:        row.WorktreePath,
		BranchName:          row.BranchName,
		PromptSnapshot:      row.PromptSnapshot,
		ResultSummary:       row.ResultSummary,
		ErrorCode:           int32Ptr(row.ErrorCode),
		ErrorMsg:            row.ErrorMsg.String,
		QueuedAt:            instant(row.QueuedAt),
		StartedAt:           timePtr(row.StartedAt),
		EndedAt:             timePtr(row.EndedAt),
	}, nil
}

func tasksFromRows(rows []IssueTask) ([]contract.IssueTask, error) {
	out := make([]contract.IssueTask, 0, len(rows))
	for i := range rows {
		item, err := taskFromRow(&rows[i])
		if err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, nil
}
