package service

import (
	"encoding/json"
	"fmt"
	"math"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func snapshot(in *contract.Snapshot) (*v1.GetConversationData, error) {
	turns, err := mapSliceErr(in.Turns.Turns, turnContent)
	if err != nil {
		return nil, err
	}
	return &v1.GetConversationData{
		Conversation:  summary(&in.Conversation),
		Settings:      settings(in.Settings),
		Turns:         turns,
		HasOlderTurns: in.Turns.HasOlderTurns,
		Queue:         queueProto(in.Queue.Queue),
		Submissions:   mapSlice(in.Queue.Submissions, submission),
		LastSeq:       in.LastSeq,
	}, nil
}

func summary(in *contract.Conversation) *v1.Conversation {
	out := &v1.Conversation{
		ConversationId:          in.ID,
		Version:                 in.Version,
		Provider:                string(in.Provider),
		AgentId:                 in.AgentID,
		Title:                   in.Title,
		Cwd:                     in.Cwd,
		Status:                  in.Status,
		Archived:                in.Archived,
		Pinned:                  in.Pinned,
		QueueCount:              in.QueueCount,
		PendingInteractionCount: in.PendingInteractionCount,
		BackgroundTasks:         in.BackgroundTasks,
		CreatedAt:               timestamppb.New(in.CreatedAt),
		LastTurnSentAt:          timestamppb.New(in.LastTurnSentAt),
		ReadCompletionSeq:       in.ReadCompletionSeq,
		ParentSessionId:         in.ParentSessionID,
	}
	if in.Completion != nil {
		out.Completion = &v1.CompletionPosition{TurnId: in.Completion.TurnID, Seq: in.Completion.Seq}
	}
	return out
}

func settings(in contract.Settings) *v1.Settings {
	return &v1.Settings{
		Model:           in.Model,
		ReasoningEffort: in.ReasoningEffort,
		Speed:           in.Speed,
		PermissionMode:  string(in.PermissionMode),
	}
}

func settingsPatch(in *v1.SettingsPatch) contract.SettingsPatch {
	if in == nil {
		return contract.SettingsPatch{}
	}
	return contract.SettingsPatch{
		Model:           in.Model,
		ReasoningEffort: in.ReasoningEffort,
		Speed:           in.Speed,
		PermissionMode:  in.PermissionMode,
	}
}

func sessionResource(in *contract.SessionResource) *v1.ConversationResource {
	out := &v1.ConversationResource{Seq: in.Seq, TurnId: in.TurnID, ItemId: in.ItemID}
	if in.File != nil {
		out.File = fileReference(in.File)
	}
	if in.Attachment != nil {
		out.Attachment = attachment(in.Attachment)
	}
	if change := in.Change; change != nil {
		out.Change = &v1.ChangeRevision{
			Index: change.Index, Path: change.Path, MovePath: change.MovePath,
			Kind: string(change.Kind), HasDiff: change.HasDiff, Status: string(change.Status), Evidence: change.Evidence,
		}
	}
	return out
}

func providerUsage(in *contract.ProviderUsage) *v1.ReadUsageData {
	out := &v1.ReadUsageData{
		Plan: in.Account.Plan, Stale: in.Account.Stale, AccountUnavailable: in.Account.Unavailable,
		AccountUpdatedAt: optionalTime(in.Account.UpdatedAt),
		Windows: mapSlice(in.Account.Windows, func(window *contract.UsageWindow) *v1.ProviderUsageWindow {
			return &v1.ProviderUsageWindow{
				Id: window.ID, Label: window.Label, UsedPercent: window.UsedPercent, ResetsAt: optionalTime(window.ResetsAt),
			}
		}),
	}
	if ctxUsage := in.Context; ctxUsage != nil {
		out.Context = &v1.ContextUsage{
			UsedTokens: ctxUsage.UsedTokens, LimitTokens: ctxUsage.LimitTokens, Model: ctxUsage.Model,
		}
	}
	return out
}

func fileReference(ref *contract.FileRef) *v1.FileRef {
	return &v1.FileRef{FileId: ref.ID, Name: ref.Name, MimeType: ref.MimeType, Size: ref.Size}
}

func attachment(in *contract.Attachment) *v1.Attachment {
	return &v1.Attachment{ResourceId: in.ResourceID, Name: in.Name, MimeType: in.MimeType, Size: in.Size}
}

func turnContent(in *contract.TurnContent) (*v1.TurnContent, error) {
	items, err := mapSliceErr(in.Items, sessionItemJSON)
	if err != nil {
		return nil, err
	}
	return &v1.TurnContent{
		Turn:         turn(&in.Turn),
		Messages:     mapSlice(in.Messages, message),
		Items:        items,
		Interactions: mapSlice(in.Interactions, interaction),
	}, nil
}

func sessionItemJSON(in *contract.TurnItem) (string, error) {
	data, err := json.Marshal(in)
	if err != nil {
		return "", fmt.Errorf("encode session item %s: %w", in.ItemID, err)
	}
	return string(data), nil
}

func turnNavigation(in *contract.TurnNavigationPage) (*v1.GetTurnNavigationData, error) {
	turns, err := mapSliceErr(in.Turns, turnContent)
	if err != nil {
		return nil, err
	}
	return &v1.GetTurnNavigationData{
		Count: in.Count, HasEarlier: in.HasEarlier, HasLater: in.HasLater, Turns: turns,
		Entries: mapSlice(in.Entries, func(entry *contract.TurnNavigationEntry) *v1.TurnNavigationEntry {
			return &v1.TurnNavigationEntry{TurnId: entry.TurnID, Index: entry.Index, Preview: entry.Preview}
		}),
	}, nil
}

func turn(in *contract.Turn) *v1.Turn {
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

func event(in *contract.Event) *v1.ConversationEvent {
	return &v1.ConversationEvent{
		Seq:       in.Seq,
		TurnId:    in.TurnID,
		ItemId:    in.ItemID,
		Type:      in.Type,
		CreatedAt: timestamppb.New(in.CreatedAt),
		FirstSeq:  in.FirstSeq,
		Payload:   string(in.Payload),
	}
}

func interaction(in *contract.Interaction) *v1.Interaction {
	return &v1.Interaction{
		InteractionId: in.ID, TurnId: in.TurnID, ItemId: in.ItemID, Kind: string(in.Kind),
		Status: string(in.Status), Detached: in.Detached, CreatedAt: timestamppb.New(in.CreatedAt),
		ResolvedAt: optionalTime(in.ResolvedAt), Request: string(in.Request), Answer: string(in.Answer),
	}
}

func message(in *contract.Message) *v1.Message {
	return &v1.Message{
		MessageId: in.ID, TurnId: in.TurnID, Seq: in.Seq, SubmissionId: in.SubmissionID, Text: in.Text,
		Steered: in.Steered, CreatedAt: timestamppb.New(in.CreatedAt), Kind: in.Kind,
		Attachments: mapSlice(in.Attachments, attachment),
	}
}

func queueProto(in contract.Queue) *v1.Queue {
	return &v1.Queue{
		HiddenCount:          int32(min(max(in.HiddenCount, 0), math.MaxInt32)),
		Revision:             in.Revision,
		Paused:               in.Paused,
		Reason:               reason(in.Reason),
		SubmissionIds:        in.SubmissionIDs,
		PrioritySubmissionId: in.PrioritySubmissionID,
	}
}

func submission(in *contract.Submission) *v1.Submission {
	return &v1.Submission{
		SubmissionId:    in.ID,
		Status:          in.Status,
		Input:           string(in.Input),
		CreatedAt:       timestamppb.New(in.CreatedAt),
		ClientRequestId: in.RequestID,
	}
}

func submitResult(in *contract.SubmitResult) *v1.SubmitData {
	out := &v1.SubmitData{Submission: submission(&in.Submission), Queue: queueProto(in.Queue)}
	if in.Turn != nil {
		out.Turn = turn(in.Turn)
	}
	return out
}

func createResult(in *contract.CreateResult) *v1.CreateConversationData {
	out := &v1.CreateConversationData{Conversation: summary(&in.Conversation)}
	if in.Submit != nil {
		out.Submission = submission(&in.Submit.Submission)
		out.Queue = queueProto(in.Submit.Queue)
		if in.Submit.Turn != nil {
			out.Turn = turn(in.Submit.Turn)
		}
	}
	return out
}

func reason(in *contract.Reason) *v1.Reason {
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

func mapSliceErr[T, U any](values []T, convert func(*T) (U, error)) ([]U, error) {
	out := make([]U, 0, len(values))
	for i := range values {
		mapped, err := convert(&values[i])
		if err != nil {
			return nil, err
		}
		out = append(out, mapped)
	}
	return out, nil
}
