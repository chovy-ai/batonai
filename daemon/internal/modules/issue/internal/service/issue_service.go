package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// IssueService serves Connect RPCs for issues, statuses, labels, and project stats.
type IssueService struct {
	board *board.Manager
}

var _ daemonv1connect.IssueServiceHandler = (*IssueService)(nil)

// NewIssueService constructs an IssueService backed by the board Manager.
func NewIssueService(b *board.Manager) *IssueService {
	return &IssueService{board: b}
}

// Route mounts IssueService on the Connect mux.
func (s *IssueService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewIssueServiceHandler(s, opts...)
}

// ListStatuses returns the issue status catalog.
func (s *IssueService) ListStatuses(ctx context.Context, req *connect.Request[v1.ListStatusesRequest]) (*connect.Response[v1.ListStatusesResponse], error) {
	items, err := s.board.ListStatuses(ctx, req.Msg.GetIncludeArchived())
	return reply.Of(ctx, &v1.ListStatusesResponse{Data: &v1.ListStatusesData{Statuses: mapSlice(items, statusView)}}, err), nil
}

// ListIssues returns filtered issues or incremental deltas after after_list_seq.
func (s *IssueService) ListIssues(ctx context.Context, req *connect.Request[v1.ListIssuesRequest]) (*connect.Response[v1.ListIssuesResponse], error) {
	msg := req.Msg
	filter := contract.IssueFilter{
		ProjectID:       msg.ProjectId,
		ParentIssueID:   msg.ParentIssueId,
		Status:          msg.Status,
		AssigneeID:      msg.AssigneeId,
		LabelIDs:        msg.GetLabelIds(),
		IncludeArchived: msg.GetIncludeArchived(),
		AfterListSeq:    msg.GetAfterListSeq(),
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		filter.Priority = &pr
	}
	list, err := s.board.ListIssues(ctx, &filter)
	return reply.Of(ctx, &v1.ListIssuesResponse{Data: &v1.ListIssuesData{
		ListSeq: list.ListSeq,
		Issues:  mapSlice(list.Issues, issueView),
	}}, err), nil
}

// GetIssue returns one issue with files and labels.
func (s *IssueService) GetIssue(ctx context.Context, req *connect.Request[v1.GetIssueRequest]) (*connect.Response[v1.GetIssueResponse], error) {
	item, err := s.board.GetIssue(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.GetIssueResponse{Data: &v1.GetIssueData{Issue: issueView(&item)}}, err), nil
}

// CreateIssue creates a new issue.
func (s *IssueService) CreateIssue(ctx context.Context, req *connect.Request[v1.CreateIssueRequest]) (*connect.Response[v1.CreateIssueResponse], error) {
	msg := req.Msg
	input := contract.CreateIssueInput{
		ProjectID:     msg.ProjectId,
		ParentIssueID: msg.ParentIssueId,
		Title:         msg.GetTitle(),
		Description:   msg.GetDescription(),
		FileIDs:       msg.GetFileIds(),
		Paths:         pathRefsFromProto(msg.GetPaths()),
		Status:        msg.Status,
		Position:      msg.Position,
		Cwd:           msg.GetCwd(),
		AssigneeID:    msg.AssigneeId,
		CreatorKind:   contract.ActorKindUser,
		LabelIDs:      msg.GetLabelIds(),
		StartAt:       protoTimePtr(msg.GetStartAt()),
		DueAt:         protoTimePtr(msg.GetDueAt()),
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		input.Priority = &pr
	}
	if msg.AssigneeKind != nil {
		ak := contract.AssigneeKind(msg.GetAssigneeKind())
		input.AssigneeKind = &ak
	}
	item, err := s.board.CreateIssue(ctx, &input)
	return reply.Of(ctx, &v1.CreateIssueResponse{Data: &v1.CreateIssueData{Issue: issueView(&item)}}, err), nil
}

// UpdateIssue applies partial updates to an active issue.
func (s *IssueService) UpdateIssue(ctx context.Context, req *connect.Request[v1.UpdateIssueRequest]) (*connect.Response[v1.UpdateIssueResponse], error) {
	msg := req.Msg
	patch := contract.UpdateIssuePatch{
		ExpectedRevision: msg.ExpectedRevision,
		ProjectID:        msg.ProjectId,
		ClearProject:     msg.GetClearProject(),
		ParentIssueID:    msg.ParentIssueId,
		ClearParent:      msg.GetClearParent(),
		Title:            msg.Title,
		Description:      msg.Description,
		Status:           msg.Status,
		Position:         msg.Position,
		Cwd:              msg.Cwd,
		AssigneeID:       msg.AssigneeId,
		ClearAssignee:    msg.GetClearAssignee(),
		StartAt:          protoTimePtr(msg.GetStartAt()),
		ClearStartAt:     msg.GetClearStartAt(),
		DueAt:            protoTimePtr(msg.GetDueAt()),
		ClearDueAt:       msg.GetClearDueAt(),
		Pinned:           msg.Pinned,
		ActorKind:        contract.ActorKindUser,
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		patch.Priority = &pr
	}
	if msg.AssigneeKind != nil {
		ak := contract.AssigneeKind(msg.GetAssigneeKind())
		patch.AssigneeKind = &ak
	}
	if fileIDs := msg.GetFileIds(); fileIDs != nil {
		vals := fileIDs.GetValues()
		if vals == nil {
			vals = []string{}
		}
		patch.FileIDs = &vals
	}
	if paths := msg.GetPaths(); paths != nil {
		vals := pathRefsFromProto(paths.GetValues())
		if vals == nil {
			vals = []contract.PathRef{}
		}
		patch.Paths = &vals
	}
	if labelIDs := msg.GetLabelIds(); labelIDs != nil {
		vals := labelIDs.GetValues()
		if vals == nil {
			vals = []string{}
		}
		patch.LabelIDs = &vals
	}
	item, err := s.board.UpdateIssue(ctx, msg.GetIssueId(), &patch)
	return reply.Of(ctx, &v1.UpdateIssueResponse{Data: &v1.UpdateIssueData{Issue: issueView(&item)}}, err), nil
}

// MoveIssue updates an issue's status column and position.
func (s *IssueService) MoveIssue(ctx context.Context, req *connect.Request[v1.MoveIssueRequest]) (*connect.Response[v1.MoveIssueResponse], error) {
	msg := req.Msg
	item, err := s.board.MoveIssue(ctx, msg.GetIssueId(), msg.GetStatus(), msg.GetPosition(), msg.ExpectedRevision)
	return reply.Of(ctx, &v1.MoveIssueResponse{Data: &v1.MoveIssueData{Issue: issueView(&item)}}, err), nil
}

// BatchUpdateIssues updates up to 100 issues atomically.
func (s *IssueService) BatchUpdateIssues(ctx context.Context, req *connect.Request[v1.BatchUpdateIssuesRequest]) (*connect.Response[v1.BatchUpdateIssuesResponse], error) {
	msg := req.Msg
	patch := contract.BatchUpdatePatch{
		IssueIDs:      msg.GetIssueIds(),
		Status:        msg.Status,
		ProjectID:     msg.ProjectId,
		ClearProject:  msg.GetClearProject(),
		AssigneeID:    msg.AssigneeId,
		ClearAssignee: msg.GetClearAssignee(),
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		patch.Priority = &pr
	}
	if msg.AssigneeKind != nil {
		ak := contract.AssigneeKind(msg.GetAssigneeKind())
		patch.AssigneeKind = &ak
	}
	items, err := s.board.BatchUpdateIssues(ctx, &patch)
	return reply.Of(ctx, &v1.BatchUpdateIssuesResponse{Data: &v1.BatchUpdateIssuesData{Issues: mapSlice(items, issueView)}}, err), nil
}

// ArchiveIssue archives an issue and cancels active tasks.
func (s *IssueService) ArchiveIssue(ctx context.Context, req *connect.Request[v1.ArchiveIssueRequest]) (*connect.Response[v1.ArchiveIssueResponse], error) {
	item, err := s.board.ArchiveIssue(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.ArchiveIssueResponse{Data: &v1.ArchiveIssueData{Issue: issueView(&item)}}, err), nil
}

// RestoreIssue restores an archived issue.
func (s *IssueService) RestoreIssue(ctx context.Context, req *connect.Request[v1.RestoreIssueRequest]) (*connect.Response[v1.RestoreIssueResponse], error) {
	item, err := s.board.RestoreIssue(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.RestoreIssueResponse{Data: &v1.RestoreIssueData{Issue: issueView(&item)}}, err), nil
}

// DeleteIssue permanently deletes an issue, its comments/tasks, sessions, attachments, and worktree.
func (s *IssueService) DeleteIssue(ctx context.Context, req *connect.Request[v1.DeleteIssueRequest]) (*connect.Response[v1.DeleteIssueResponse], error) {
	err := s.board.DeleteIssue(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.DeleteIssueResponse{Data: &v1.DeleteIssueData{}}, err), nil
}

// GetProjectIssueStats returns aggregated issue counts per project.
func (s *IssueService) GetProjectIssueStats(ctx context.Context, req *connect.Request[v1.GetProjectIssueStatsRequest]) (*connect.Response[v1.GetProjectIssueStatsResponse], error) {
	items, err := s.board.GetProjectIssueStats(ctx, req.Msg.GetProjectIds())
	return reply.Of(ctx, &v1.GetProjectIssueStatsResponse{Data: &v1.GetProjectIssueStatsData{Stats: mapSlice(items, statsView)}}, err), nil
}

// ListLabels returns global labels plus project-scoped labels when project_id is provided.
func (s *IssueService) ListLabels(ctx context.Context, req *connect.Request[v1.ListLabelsRequest]) (*connect.Response[v1.ListLabelsResponse], error) {
	items, err := s.board.ListLabels(ctx, req.Msg.ProjectId)
	return reply.Of(ctx, &v1.ListLabelsResponse{Data: &v1.ListLabelsData{Labels: mapSlice(items, labelView)}}, err), nil
}

// CreateLabel creates a global or project-scoped label.
func (s *IssueService) CreateLabel(ctx context.Context, req *connect.Request[v1.CreateLabelRequest]) (*connect.Response[v1.CreateLabelResponse], error) {
	msg := req.Msg
	item, err := s.board.CreateLabel(ctx, contract.CreateLabelInput{
		ProjectID:   msg.ProjectId,
		Name:        msg.GetName(),
		Color:       msg.GetColor(),
		Description: msg.GetDescription(),
	})
	return reply.Of(ctx, &v1.CreateLabelResponse{Data: &v1.CreateLabelData{Label: labelView(&item)}}, err), nil
}

// UpdateLabel updates an existing label.
func (s *IssueService) UpdateLabel(ctx context.Context, req *connect.Request[v1.UpdateLabelRequest]) (*connect.Response[v1.UpdateLabelResponse], error) {
	msg := req.Msg
	item, err := s.board.UpdateLabel(ctx, msg.GetLabelId(), contract.UpdateLabelPatch{
		Name:        msg.Name,
		Color:       msg.Color,
		Description: msg.Description,
	})
	return reply.Of(ctx, &v1.UpdateLabelResponse{Data: &v1.UpdateLabelData{Label: labelView(&item)}}, err), nil
}

// DeleteLabel deletes a label.
func (s *IssueService) DeleteLabel(ctx context.Context, req *connect.Request[v1.DeleteLabelRequest]) (*connect.Response[v1.DeleteLabelResponse], error) {
	err := s.board.DeleteLabel(ctx, req.Msg.GetLabelId())
	return reply.Of(ctx, &v1.DeleteLabelResponse{Data: &v1.DeleteLabelData{}}, err), nil
}

// SetIssueLabels replaces the labels attached to an issue.
func (s *IssueService) SetIssueLabels(ctx context.Context, req *connect.Request[v1.SetIssueLabelsRequest]) (*connect.Response[v1.SetIssueLabelsResponse], error) {
	msg := req.Msg
	item, err := s.board.SetIssueLabels(ctx, msg.GetIssueId(), msg.GetLabelIds())
	return reply.Of(ctx, &v1.SetIssueLabelsResponse{Data: &v1.SetIssueLabelsData{Issue: issueView(&item)}}, err), nil
}
