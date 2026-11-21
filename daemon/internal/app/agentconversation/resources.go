package agentconversation

import (
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func snapshot(in *biz.Snapshot) *v1.GetConversationData {
	return &v1.GetConversationData{
		Conversation: summary(&in.Conversation), Settings: settings(in.Settings), Turns: mapSlice(in.Turns.Turns, turnContent),
		HasOlderTurns: in.Turns.HasOlderTurns, Queue: queue(in.Queue.Queue), Submissions: mapSlice(in.Queue.Submissions, submission), LastSeq: in.LastSeq,
	}
}

func summary(in *biz.Conversation) *v1.Conversation {
	return &v1.Conversation{
		ConversationId: in.ID, ListSeq: in.ListSeq, Provider: string(in.Provider), Title: in.Title,
		Cwd: in.Cwd, Status: in.Status, Archived: in.Archived, QueueCount: in.QueueCount,
		PendingInteractionCount: in.PendingInteractionCount, LastMessagePreview: in.LastMessagePreview,
		CreatedAt: timestamppb.New(in.CreatedAt), UpdatedAt: timestamppb.New(in.UpdatedAt),
	}
}

func settings(in biz.Settings) *v1.Settings {
	return &v1.Settings{Model: in.Model, ReasoningEffort: in.ReasoningEffort, ServiceTier: in.ServiceTier, PermissionMode: string(in.PermissionMode)}
}

func settingsPatch(in *v1.SettingsPatch) biz.SettingsPatch {
	if in == nil {
		return biz.SettingsPatch{}
	}
	return biz.SettingsPatch{Model: in.Model, ReasoningEffort: in.ReasoningEffort, ServiceTier: in.ServiceTier, PermissionMode: in.PermissionMode}
}

func turnContent(in *biz.TurnContent) *v1.TurnContent {
	return &v1.TurnContent{
		Turn: turn(&in.Turn), Events: mapSlice(in.Events, event),
		Messages: mapSlice(in.Messages, message), Interactions: mapSlice(in.Interactions, interaction),
	}
}

func turn(in *biz.Turn) *v1.Turn {
	out := &v1.Turn{
		TurnId: in.ID, Index: in.Index, Status: string(in.Status), Reason: reason(in.Reason),
		StartedAt: timestamppb.New(in.StartedAt), CompletedAt: optionalTime(in.CompletedAt),
	}
	if usage := in.Usage; usage != nil {
		out.Usage = &v1.Usage{
			InputTokens: usage.InputTokens, CachedInputTokens: usage.CachedInputTokens,
			OutputTokens: usage.OutputTokens, ReasoningTokens: usage.ReasoningTokens, CostUsd: usage.CostUSD,
		}
	}
	return out
}

func event(in *biz.Event) *v1.ConversationEvent {
	return &v1.ConversationEvent{
		Seq: in.Seq, TurnId: in.TurnID, TurnSeq: in.TurnSeq, ItemId: in.ItemID, Type: in.Type,
		Final: in.Final, CreatedAt: timestamppb.New(in.CreatedAt), FirstSeq: in.FirstSeq, FirstAt: optionalTime(in.FirstAt),
		Payload: string(in.Payload),
	}
}

func interaction(in *biz.Interaction) *v1.Interaction {
	return &v1.Interaction{
		InteractionId: in.ID, TurnId: in.TurnID, ItemId: in.ItemID, Kind: string(in.Kind),
		Status: string(in.Status), Detached: in.Detached, CreatedAt: timestamppb.New(in.CreatedAt),
		ResolvedAt: optionalTime(in.ResolvedAt), Request: string(in.Request), Answer: string(in.Answer),
	}
}

func message(in *biz.Message) *v1.Message {
	return &v1.Message{
		MessageId: in.ID, TurnId: in.TurnID, Role: in.Role, SubmissionId: in.SubmissionID, Text: in.Text,
		Steered: in.Steered, CreatedAt: timestamppb.New(in.CreatedAt),
		Files: mapSlice(in.Files, func(ref *biz.FileRef) *v1.FileRef {
			return &v1.FileRef{FileId: ref.ID, Name: ref.Name, MimeType: ref.MimeType, Size: ref.Size}
		}),
		Paths: mapSlice(in.Paths, func(ref *biz.PathRef) *v1.PathRef {
			return &v1.PathRef{Path: ref.Path, Kind: ref.Kind}
		}),
	}
}

func queue(in biz.Queue) *v1.Queue {
	return &v1.Queue{Revision: in.Revision, Paused: in.Paused, Reason: reason(in.Reason), SubmissionIds: in.SubmissionIDs}
}

func submission(in *biz.Submission) *v1.Submission {
	return &v1.Submission{
		SubmissionId: in.ID, Status: in.Status, MessageId: in.MessageID,
		Item: string(in.Item), CreatedAt: timestamppb.New(in.CreatedAt),
	}
}

func submitResult(in *biz.SubmitResult) *v1.SubmitData {
	out := &v1.SubmitData{Submission: submission(&in.Submission), Queue: queue(in.Queue)}
	if in.Turn != nil {
		out.Turn = turn(in.Turn)
	}
	return out
}

func reason(in *biz.Reason) *v1.Reason {
	if in == nil {
		return nil
	}
	return &v1.Reason{Code: in.Code, Msg: in.Msg}
}

func optionalTime(in *time.Time) *timestamppb.Timestamp {
	if in == nil {
		return nil
	}
	return timestamppb.New(*in)
}

func mapSlice[T, U any](values []T, convert func(*T) U) []U {
	out := make([]U, 0, len(values))
	for i := range values {
		out = append(out, convert(&values[i]))
	}
	return out
}
