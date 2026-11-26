// Package service exposes Connect RPC handlers for modules/issue.
package service

import (
	"math"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func statusView(in *contract.IssueStatus) *v1.IssueStatus {
	return &v1.IssueStatus{
		Key:         in.Key,
		Name:        in.Name,
		Description: in.Description,
		Category:    string(in.Category),
		Color:       in.Color,
		Icon:        in.Icon,
		IsSystem:    in.IsSystem,
		Position:    in.Position,
		ArchivedAt:  optionalTime(in.ArchivedAt),
	}
}

func labelView(in *contract.IssueLabel) *v1.IssueLabel {
	return &v1.IssueLabel{
		LabelId:     in.ID,
		ProjectId:   optionalString(in.ProjectID),
		Name:        in.Name,
		Color:       in.Color,
		Description: in.Description,
		CreatedAt:   timestamppb.New(in.CreatedAt),
		UpdatedAt:   timestamppb.New(in.UpdatedAt),
	}
}

func issueView(in *contract.Issue) *v1.Issue {
	return &v1.Issue{
		IssueId:             in.ID,
		Number:              in.Number,
		ProjectId:           optionalString(in.ProjectID),
		ParentIssueId:       optionalString(in.ParentIssueID),
		Title:               in.Title,
		Description:         in.Description,
		Paths:               mapSlice(in.Paths, pathRefView),
		Files:               mapSlice(in.Files, fileRefView),
		Status:              in.Status,
		Priority:            string(in.Priority),
		Position:            in.Position,
		Cwd:                 in.Cwd,
		AssigneeKind:        optionalString(string(in.AssigneeKind)),
		AssigneeId:          optionalString(in.AssigneeID),
		CreatorKind:         string(in.CreatorKind),
		CreatorId:           in.CreatorID,
		ActiveTaskId:        optionalString(in.ActiveTaskID),
		PendingInteractions: clampInt32(in.PendingInteractions),
		WorktreePath:        in.WorktreePath,
		BranchName:          in.BranchName,
		StartAt:             optionalTime(in.StartAt),
		DueAt:               optionalTime(in.DueAt),
		ArchivedAt:          optionalTime(in.ArchivedAt),
		PinnedAt:            optionalTime(in.PinnedAt),
		Revision:            in.Revision,
		StatusRevision:      in.StatusRevision,
		ListSeq:             in.ListSeq,
		LastActivityAt:      timestamppb.New(in.LastActivityAt),
		CreatedAt:           timestamppb.New(in.CreatedAt),
		UpdatedAt:           timestamppb.New(in.UpdatedAt),
		Labels:              mapSlice(in.Labels, labelView),
	}
}

func commentView(in *contract.IssueComment) *v1.IssueComment {
	return &v1.IssueComment{
		CommentId:    in.ID,
		IssueId:      in.IssueID,
		ParentId:     optionalString(in.ParentID),
		AuthorKind:   string(in.AuthorKind),
		AuthorId:     in.AuthorID,
		SourceTaskId: optionalString(in.SourceTaskID),
		Content:      in.Content,
		Files:        mapSlice(in.Files, fileRefView),
		Paths:        mapSlice(in.Paths, pathRefView),
		ResolvedAt:   optionalTime(in.ResolvedAt),
		DeletedAt:    optionalTime(in.DeletedAt),
		Revision:     in.Revision,
		CreatedAt:    timestamppb.New(in.CreatedAt),
		UpdatedAt:    timestamppb.New(in.UpdatedAt),
	}
}

func activityView(in *contract.IssueActivity) *v1.IssueActivity {
	return &v1.IssueActivity{
		ActivityId: in.ID,
		IssueId:    in.IssueID,
		ActorKind:  string(in.ActorKind),
		ActorId:    in.ActorID,
		Action:     in.Action,
		Details:    in.Details,
		CreatedAt:  timestamppb.New(in.CreatedAt),
	}
}

func taskView(in *contract.IssueTask) *v1.IssueTask {
	return &v1.IssueTask{
		TaskId:              in.ID,
		IssueId:             in.IssueID,
		AgentId:             in.AgentID,
		SessionId:           optionalString(in.SessionID),
		TurnId:              optionalString(in.TurnID),
		StartSeq:            in.StartSeq,
		Status:              string(in.Status),
		TriggerKind:         string(in.TriggerKind),
		TriggerCommentId:    optionalString(in.TriggerCommentID),
		CoalescedCommentIds: in.CoalescedCommentIDs,
		ForceFreshSession:   in.ForceFreshSession,
		Cwd:                 in.Cwd,
		WorktreePath:        in.WorktreePath,
		BranchName:          in.BranchName,
		ResultSummary:       in.ResultSummary,
		ErrorCode:           in.ErrorCode,
		ErrorMsg:            optionalString(in.ErrorMsg),
		QueuedAt:            timestamppb.New(in.QueuedAt),
		StartedAt:           optionalTime(in.StartedAt),
		EndedAt:             optionalTime(in.EndedAt),
	}
}

func statsView(in *contract.ProjectIssueStats) *v1.ProjectIssueStats {
	return &v1.ProjectIssueStats{
		ProjectId:   in.ProjectID,
		Total:       clampInt32(in.Total),
		Unstarted:   clampInt32(in.Unstarted),
		Started:     clampInt32(in.Started),
		Done:        clampInt32(in.Done),
		Closed:      clampInt32(in.Closed),
		ActiveTasks: clampInt32(in.ActiveTasks),
	}
}

func worktreeStatusView(in *contract.WorktreeStatus) *v1.IssueWorktreeStatus {
	return &v1.IssueWorktreeStatus{
		Exists:       in.Exists,
		WorktreePath: in.WorktreePath,
		BranchName:   in.BranchName,
		DirtyFiles:   clampInt32(in.DirtyFiles),
	}
}

func clampInt32(v int) int32 {
	if v < 0 {
		return 0
	}
	if v > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(v)
}

func toolFileEntryView(in *contract.ToolFileEntry) *v1.ToolFileEntry {
	return &v1.ToolFileEntry{
		Source:    in.Source,
		SourceId:  in.SourceID,
		FileId:    in.FileID,
		Name:      in.Name,
		MimeType:  in.MimeType,
		Size:      in.Size,
		LocalPath: in.LocalPath,
	}
}

func fileRefView(in *contract.FileRef) *v1.FileRef {
	return &v1.FileRef{
		FileId:   in.ID,
		Name:     in.Name,
		MimeType: in.MimeType,
		Size:     in.Size,
	}
}

func pathRefView(in *contract.PathRef) *v1.PathRef {
	return &v1.PathRef{
		Path: in.Path,
		Kind: in.Kind,
	}
}

func pathRefsFromProto(in []*v1.PathRef) []contract.PathRef {
	if len(in) == 0 {
		return nil
	}
	out := make([]contract.PathRef, 0, len(in))
	for _, ref := range in {
		out = append(out, contract.PathRef{Path: ref.GetPath(), Kind: ref.GetKind()})
	}
	return out
}

func turnContentView(in *contract.TurnContent) *v1.TurnContent {
	t := &in.Turn
	turnProto := &v1.Turn{
		TurnId:      t.ID,
		Index:       t.Index,
		Status:      string(t.Status),
		StartedAt:   timestamppb.New(t.StartedAt),
		CompletedAt: optionalTime(t.CompletedAt),
	}
	if t.Reason != nil {
		turnProto.Reason = &v1.Reason{Code: t.Reason.Code, Msg: t.Reason.Msg}
	}
	if t.Usage != nil {
		turnProto.Usage = &v1.Usage{
			InputTokens:       t.Usage.InputTokens,
			CachedInputTokens: t.Usage.CachedInputTokens,
			OutputTokens:      t.Usage.OutputTokens,
			ReasoningTokens:   t.Usage.ReasoningTokens,
			CostUsd:           t.Usage.CostUSD,
		}
	}

	msgs := make([]*v1.Message, 0, len(in.Messages))
	for i := range in.Messages {
		m := &in.Messages[i]
		msgs = append(msgs, &v1.Message{
			MessageId:    m.ID,
			TurnId:       m.TurnID,
			Role:         m.Role,
			SubmissionId: m.SubmissionID,
			Text:         m.Text,
			Steered:      m.Steered,
			CreatedAt:    timestamppb.New(m.CreatedAt),
			Kind:         m.Kind,
			Files:        mapSlice(m.Files, fileRefView),
			Paths:        mapSlice(m.Paths, pathRefView),
		})
	}

	interactions := make([]*v1.Interaction, 0, len(in.Interactions))
	for i := range in.Interactions {
		it := &in.Interactions[i]
		interactions = append(interactions, &v1.Interaction{
			InteractionId: it.ID,
			TurnId:        it.TurnID,
			ItemId:        it.ItemID,
			Kind:          string(it.Kind),
			Status:        string(it.Status),
			Detached:      it.Detached,
			CreatedAt:     timestamppb.New(it.CreatedAt),
			ResolvedAt:    optionalTime(it.ResolvedAt),
			Request:       string(it.Request),
			Answer:        string(it.Answer),
		})
	}

	return &v1.TurnContent{
		Turn:         turnProto,
		Events:       mapSlice(in.Events, eventView),
		Messages:     msgs,
		Interactions: interactions,
	}
}

func eventView(in *contract.SessionEvent) *v1.ConversationEvent {
	return &v1.ConversationEvent{
		Seq:       in.Seq,
		TurnId:    in.TurnID,
		TurnSeq:   in.TurnSeq,
		ItemId:    in.ItemID,
		Type:      in.Type,
		Final:     in.Final,
		CreatedAt: timestamppb.New(in.CreatedAt),
		FirstSeq:  in.FirstSeq,
		FirstAt:   optionalTime(in.FirstAt),
		Payload:   string(in.Payload),
	}
}

func toolAuthFromProto(in *v1.ToolAuth) contract.ToolAuth {
	if in == nil {
		return contract.ToolAuth{}
	}
	return contract.ToolAuth{
		IssueID:   in.GetIssueId(),
		SessionID: in.GetSessionId(),
		Token:     in.GetToken(),
	}
}

func optionalString(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

func optionalTime(value *time.Time) *timestamppb.Timestamp {
	if value == nil {
		return nil
	}
	return timestamppb.New(*value)
}

func protoTimePtr(ts *timestamppb.Timestamp) *time.Time {
	if ts == nil {
		return nil
	}
	t := ts.AsTime().UTC()
	return &t
}

func mapSlice[T, U any](values []T, convert func(*T) U) []U {
	out := make([]U, 0, len(values))
	for i := range values {
		out = append(out, convert(&values[i]))
	}
	return out
}
