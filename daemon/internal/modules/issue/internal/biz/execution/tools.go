package execution

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

// ToolGetIssue returns the current issue details and recent non-deleted comments.
func (e *Engine) ToolGetIssue(ctx context.Context, auth contract.ToolAuth) (contract.ToolIssueView, error) {
	if _, err := e.verifyToolAuth(ctx, auth); err != nil {
		return contract.ToolIssueView{}, err
	}
	bp := e.boardPort()
	cp := e.commentPort()
	if bp == nil || cp == nil {
		return contract.ToolIssueView{}, errors.New("issue tool ports not configured")
	}
	issue, err := bp.GetIssue(ctx, auth.IssueID)
	if err != nil {
		return contract.ToolIssueView{}, fmt.Errorf("tool get issue %s: %w", auth.IssueID, err)
	}
	comments, err := cp.ListRecentComments(ctx, auth.IssueID, maxRecentCommentsForTool)
	if err != nil {
		return contract.ToolIssueView{}, fmt.Errorf("tool list comments for issue %s: %w", auth.IssueID, err)
	}
	return contract.ToolIssueView{
		Issue:          issue,
		RecentComments: comments,
	}, nil
}

// ToolListIssueFiles returns all non-deleted issue and comment files (with resolved local disk paths) and path references.
func (e *Engine) ToolListIssueFiles(ctx context.Context, auth contract.ToolAuth) (contract.ToolIssueFiles, error) {
	if _, err := e.verifyToolAuth(ctx, auth); err != nil {
		return contract.ToolIssueFiles{}, err
	}
	var issue contract.Issue
	var issueFiles []contract.FileRef
	var comments []contract.IssueComment
	var commentFiles map[string][]contract.FileRef

	err := e.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var err error
		issue, err = e.repo.GetIssue(readCtx, auth.IssueID)
		if err != nil {
			return fmt.Errorf("load issue %s: %w", auth.IssueID, err)
		}
		issueFiles, err = e.repo.ListIssueFiles(readCtx, auth.IssueID)
		if err != nil {
			return fmt.Errorf("list issue files %s: %w", auth.IssueID, err)
		}
		comments, err = e.repo.ListCommentsByIssue(readCtx, auth.IssueID)
		if err != nil {
			return fmt.Errorf("list comments for issue %s: %w", auth.IssueID, err)
		}
		commentFiles, err = e.repo.ListCommentFilesByIssue(readCtx, auth.IssueID)
		if err != nil {
			return fmt.Errorf("list comment files for issue %s: %w", auth.IssueID, err)
		}
		return nil
	})
	if err != nil {
		return contract.ToolIssueFiles{}, fmt.Errorf("tool list issue files transaction: %w", err)
	}

	entries := make([]contract.ToolFileEntry, 0, len(issueFiles))
	paths := make([]contract.PathRef, 0, len(issue.Paths))
	paths = append(paths, issue.Paths...)

	for _, f := range issueFiles {
		entries = append(entries, contract.ToolFileEntry{
			Source:    "issue",
			SourceID:  issue.ID,
			FileID:    f.ID,
			Name:      f.Name,
			MimeType:  f.MimeType,
			Size:      f.Size,
			LocalPath: e.resolveLocalFilePath(ctx, f.ID),
		})
	}
	for i := range comments {
		c := &comments[i]
		if c.DeletedAt != nil {
			continue
		}
		paths = append(paths, c.Paths...)
		for _, f := range commentFiles[c.ID] {
			entries = append(entries, contract.ToolFileEntry{
				Source:    "comment",
				SourceID:  c.ID,
				FileID:    f.ID,
				Name:      f.Name,
				MimeType:  f.MimeType,
				Size:      f.Size,
				LocalPath: e.resolveLocalFilePath(ctx, f.ID),
			})
		}
	}

	return contract.ToolIssueFiles{
		Files: entries,
		Paths: dedupePaths(paths),
	}, nil
}

// ToolUpdateIssueStatus updates the current issue's status on behalf of the running agent without self-interrupting.
func (e *Engine) ToolUpdateIssueStatus(ctx context.Context, auth contract.ToolAuth, status string) (contract.Issue, error) {
	task, err := e.verifyToolAuth(ctx, auth)
	if err != nil {
		return contract.Issue{}, err
	}
	bp := e.boardPort()
	if bp == nil {
		return contract.Issue{}, errors.New("issue board port not configured")
	}
	trimmed := strings.TrimSpace(status)
	updated, err := bp.UpdateIssue(ctx, auth.IssueID, &contract.UpdateIssuePatch{
		Status:       &trimmed,
		ActorKind:    contract.ActorKindAgent,
		ActorID:      task.AgentID,
		CallerTaskID: task.ID,
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("tool update issue status %s: %w", auth.IssueID, err)
	}
	return updated, nil
}

// ToolAddComment posts an agent-authored comment linked to the running task (suppressing fallback comment and self-trigger).
func (e *Engine) ToolAddComment(
	ctx context.Context,
	auth contract.ToolAuth,
	content string,
	parentID *string,
) (contract.IssueComment, error) {
	task, err := e.verifyToolAuth(ctx, auth)
	if err != nil {
		return contract.IssueComment{}, err
	}
	cp := e.commentPort()
	if cp == nil {
		return contract.IssueComment{}, errors.New("issue comment port not configured")
	}
	created, err := cp.CreateComment(ctx, &contract.CreateCommentInput{
		IssueID:      auth.IssueID,
		ParentID:     parentID,
		AuthorKind:   contract.ActorKindAgent,
		AuthorID:     task.AgentID,
		SourceTaskID: task.ID,
		Content:      content,
	})
	if err != nil {
		return contract.IssueComment{}, fmt.Errorf("tool add comment on issue %s: %w", auth.IssueID, err)
	}
	return created, nil
}

// ToolListSubIssues lists direct child issues under the current issue.
func (e *Engine) ToolListSubIssues(ctx context.Context, auth contract.ToolAuth) ([]contract.Issue, error) {
	if _, err := e.verifyToolAuth(ctx, auth); err != nil {
		return nil, err
	}
	bp := e.boardPort()
	if bp == nil {
		return nil, errors.New("issue board port not configured")
	}
	items, err := bp.ListSubIssues(ctx, auth.IssueID)
	if err != nil {
		return nil, fmt.Errorf("tool list sub-issues %s: %w", auth.IssueID, err)
	}
	return items, nil
}

// ToolCreateSubIssue creates an unassigned child issue under the current issue,
// enforcing max sub-issues (20) and max nesting depth (2) to prevent runaway fan-out.
func (e *Engine) ToolCreateSubIssue(
	ctx context.Context,
	auth contract.ToolAuth,
	input contract.ToolCreateSubIssueInput,
) (contract.Issue, error) {
	task, err := e.verifyToolAuth(ctx, auth)
	if err != nil {
		return contract.Issue{}, err
	}
	bp := e.boardPort()
	if bp == nil {
		return contract.Issue{}, errors.New("issue board port not configured")
	}
	parent, err := bp.GetIssue(ctx, auth.IssueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("tool load parent issue %s: %w", auth.IssueID, err)
	}
	depth, err := bp.AncestryDepth(ctx, auth.IssueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("tool compute ancestry depth %s: %w", auth.IssueID, err)
	}
	if depth >= maxSubIssueDepth {
		return contract.Issue{}, contract.ErrSubIssueLimitExceeded
	}
	existing, err := bp.ListSubIssues(ctx, auth.IssueID)
	if err != nil {
		return contract.Issue{}, fmt.Errorf("tool list existing sub-issues %s: %w", auth.IssueID, err)
	}
	if len(existing) >= maxSubIssuesPerParent {
		return contract.Issue{}, contract.ErrSubIssueLimitExceeded
	}

	var projectID *string
	if parent.ProjectID != "" {
		pid := parent.ProjectID
		projectID = &pid
	}
	parentID := parent.ID
	created, err := bp.CreateIssue(ctx, &contract.CreateIssueInput{
		ProjectID:     projectID,
		ParentIssueID: &parentID,
		Title:         input.Title,
		Description:   input.Description,
		Status:        input.Status,
		Priority:      input.Priority,
		CreatorKind:   contract.ActorKindAgent,
		CreatorID:     task.AgentID,
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("tool create sub-issue under %s: %w", auth.IssueID, err)
	}
	return created, nil
}

// verifyToolAuth validates the scoped HMAC token and confirms there is an active running issue_task
// matching (auth.IssueID, auth.SessionID).
func (e *Engine) verifyToolAuth(ctx context.Context, auth contract.ToolAuth) (contract.IssueTask, error) {
	if auth.IssueID == "" || auth.SessionID == "" || auth.Token == "" {
		return contract.IssueTask{}, contract.ErrInvalidIssueToolToken
	}
	if !e.runtime.VerifyToolToken(auth.IssueID, auth.SessionID, auth.Token) {
		return contract.IssueTask{}, contract.ErrInvalidIssueToolToken
	}
	var task contract.IssueTask
	err := e.tx.InReadTx(ctx, func(readCtx context.Context) error {
		found, ok, err := e.repo.GetRunningTaskForTool(readCtx, auth.IssueID, auth.SessionID)
		if err != nil {
			return fmt.Errorf("lookup running task for tool auth: %w", err)
		}
		if !ok {
			return contract.ErrInvalidIssueToolToken
		}
		task = found
		return nil
	})
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("verify issue tool auth: %w", err)
	}
	return task, nil
}

func (e *Engine) resolveLocalFilePath(ctx context.Context, fileID string) string {
	if e.files == nil {
		return ""
	}
	localPath, err := e.files.LocalPath(ctx, fileID)
	if err != nil {
		return ""
	}
	return localPath
}
