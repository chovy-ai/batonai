package agent

import (
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func sessionKey(agentID, sessionID string) biz.SessionKey {
	return biz.SessionKey{AgentID: agentID, SessionID: sessionID}
}

func sessionInput(in *v1.AgentSessionInput) *biz.SessionInput {
	out := &biz.SessionInput{Text: in.GetText()}
	for _, id := range in.GetFileIds() {
		out.Files = append(out.Files, biz.FileRef{ID: id})
	}
	for _, path := range in.GetPaths() {
		out.Paths = append(out.Paths, biz.PathRef{Path: path.GetPath(), Kind: path.GetKind()})
	}
	return out
}

func sessionSettingsPatch(in *v1.SettingsPatch) biz.SettingsPatch {
	if in == nil {
		return biz.SettingsPatch{}
	}
	return biz.SettingsPatch{Model: in.Model, ReasoningEffort: in.ReasoningEffort, ServiceTier: in.ServiceTier, PermissionMode: in.PermissionMode}
}

func sessionView(in *biz.Session) *v1.AgentSession {
	settings := &in.Settings
	return &v1.AgentSession{
		AgentSessionId: in.ID, AgentId: in.AgentID, Title: in.Title, Archived: in.Archived,
		LastMessagePreview: in.LastMessagePreview, ListSeq: in.ListSeq,
		CreatedAt: timestamppb.New(in.CreatedAt), UpdatedAt: timestamppb.New(in.UpdatedAt),
		Provider: string(in.Provider), Cwd: in.Cwd, ActiveTurnId: in.ActiveTurnID, LastSeq: in.LastSeq,
		PendingInteractions: in.PendingInteractions,
		Settings: &v1.Settings{
			Model: settings.Model, ReasoningEffort: settings.ReasoningEffort,
			ServiceTier: settings.ServiceTier, PermissionMode: string(settings.PermissionMode),
		},
	}
}

func turnContent(in *biz.TurnContent) *v1.AgentSessionTurn {
	return &v1.AgentSessionTurn{
		Turn: turnView(&in.Turn), Messages: mapSlice(in.Messages, messageView),
		Events: mapSlice(in.Events, eventView), Interactions: mapSlice(in.Interactions, interactionView),
	}
}

func turnView(in *biz.Turn) *v1.Turn {
	out := &v1.Turn{
		TurnId: in.ID, Index: in.Index, Status: string(in.Status),
		StartedAt: timestamppb.New(in.StartedAt), CompletedAt: optionalTime(in.CompletedAt),
	}
	if reason := in.Reason; reason != nil {
		out.Reason = &v1.Reason{Code: reason.Code, Msg: reason.Msg}
	}
	if usage := in.Usage; usage != nil {
		out.Usage = &v1.Usage{
			InputTokens: usage.InputTokens, CachedInputTokens: usage.CachedInputTokens,
			OutputTokens: usage.OutputTokens, ReasoningTokens: usage.ReasoningTokens, CostUsd: usage.CostUSD,
		}
	}
	return out
}

func eventView(in *biz.SessionEvent) *v1.AgentSessionEvent {
	return &v1.AgentSessionEvent{
		Seq: in.Seq, TurnId: in.TurnID, TurnSeq: in.TurnSeq, ItemId: in.ItemID, Type: in.Type,
		Final: in.Final, CreatedAt: timestamppb.New(in.CreatedAt), FirstSeq: in.FirstSeq,
		FirstAt: optionalTime(in.FirstAt), Payload: string(in.Payload),
	}
}

func messageView(in *biz.Message) *v1.Message {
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

func interactionView(in *biz.SessionInteraction) *v1.Interaction {
	return &v1.Interaction{
		InteractionId: in.ID, TurnId: in.TurnID, ItemId: in.ItemID, Kind: string(in.Kind),
		Status: string(in.Status), Detached: in.Detached, CreatedAt: timestamppb.New(in.CreatedAt),
		ResolvedAt: optionalTime(in.ResolvedAt), Request: string(in.Request), Answer: string(in.Answer),
	}
}

func optionalTime(value *time.Time) *timestamppb.Timestamp {
	if value == nil {
		return nil
	}
	return timestamppb.New(*value)
}

func mapSlice[T, U any](values []T, convert func(*T) U) []U {
	out := make([]U, 0, len(values))
	for i := range values {
		out = append(out, convert(&values[i]))
	}
	return out
}
