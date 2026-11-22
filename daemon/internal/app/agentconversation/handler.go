// Package agentconversation provides the conversation RPC boundary.
package agentconversation

import (
	"context"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler translates the wire resources and business results.
type Handler struct{ service biz.Service }

// New assembles the conversation RPC boundary.
func New(service biz.Service) *Handler { return &Handler{service} }

// Route mounts AgentConversationService.
func (h *Handler) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentConversationServiceHandler(h, opts...)
}

// ListConversations serves the corresponding conversation operation.
func (h *Handler) ListConversations(ctx context.Context, req *connect.Request[v1.ListConversationsRequest]) (*connect.Response[v1.ListConversationsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListConversations(ctx, msg.GetAfterListSeq())
	return reply.Of(ctx, &v1.ListConversationsResponse{Data: &v1.ListConversationsData{
		ListSeq: result.ListSeq, Conversations: mapSlice(result.Conversations, summary), Projects: mapSlice(result.Projects, folderProject),
		ProviderPermissions: mapSlice(result.ProviderPermissions, func(pref *biz.ProviderPermission) *v1.ProviderPermission {
			return &v1.ProviderPermission{Provider: string(pref.Provider), PermissionMode: string(pref.Mode)}
		}),
	}}, err), nil
}

// ReadUsage returns the latest context reading and sanitized local provider limits.
func (h *Handler) ReadUsage(ctx context.Context, req *connect.Request[v1.ReadUsageRequest]) (*connect.Response[v1.ReadUsageResponse], error) {
	msg := req.Msg
	result, err := h.service.ReadUsage(ctx, biz.Provider(msg.GetProvider()), msg.GetConversationId(), msg.GetForce())
	return reply.Of(ctx, &v1.ReadUsageResponse{Data: providerUsage(&result)}, err), nil
}

// AddFolderProject registers a directory in the local conversation list.
func (h *Handler) AddFolderProject(ctx context.Context, req *connect.Request[v1.AddFolderProjectRequest]) (*connect.Response[v1.AddFolderProjectResponse], error) {
	result, err := h.service.AddFolderProject(ctx, req.Msg.GetPath())
	return reply.Of(ctx, &v1.AddFolderProjectResponse{Data: &v1.AddFolderProjectData{Project: folderProject(&result)}}, err), nil
}

// GetConversation serves the corresponding conversation operation.
func (h *Handler) GetConversation(ctx context.Context, req *connect.Request[v1.GetConversationRequest]) (*connect.Response[v1.GetConversationResponse], error) {
	msg := req.Msg
	result, err := h.service.GetConversation(ctx, msg.GetConversationId(), msg.GetTurnLimit())
	return reply.Of(ctx, &v1.GetConversationResponse{Data: snapshot(&result)}, err), nil
}

// ListTurns serves the corresponding conversation operation.
func (h *Handler) ListTurns(ctx context.Context, req *connect.Request[v1.ListTurnsRequest]) (*connect.Response[v1.ListTurnsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListTurns(ctx, msg.GetConversationId(), msg.GetBeforeIndex(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListTurnsResponse{Data: &v1.ListTurnsData{Turns: mapSlice(result.Turns, turnContent), HasOlderTurns: result.HasOlderTurns}}, err), nil
}

// GetTurnNavigation reads an indexed transcript page and its lightweight directory entries.
func (h *Handler) GetTurnNavigation(ctx context.Context, req *connect.Request[v1.GetTurnNavigationRequest]) (*connect.Response[v1.GetTurnNavigationResponse], error) {
	msg := req.Msg
	result, err := h.service.GetTurnNavigation(ctx, msg.GetConversationId(), biz.TurnNavigationQuery{
		BeforeIndex: msg.GetBeforeIndex(), AfterIndex: msg.GetAfterIndex(), AroundIndex: msg.GetAroundIndex(),
		IncludeTurns: msg.GetIncludeTurns(), Limit: msg.GetLimit(),
	})
	return reply.Of(ctx, &v1.GetTurnNavigationResponse{Data: turnNavigation(&result)}, err), nil
}

// ListWorkspaceDirectory returns paths relative to the conversation's working directory.
func (h *Handler) ListWorkspaceDirectory(ctx context.Context, req *connect.Request[v1.ListWorkspaceDirectoryRequest]) (*connect.Response[v1.ListWorkspaceDirectoryResponse], error) {
	msg := req.Msg
	result, err := h.service.ListWorkspaceDirectory(ctx, msg.GetConversationId(), biz.WorkspaceAccess{Path: msg.GetPath(), GrantID: msg.GetGrantId()})
	return reply.Of(ctx, &v1.ListWorkspaceDirectoryResponse{Data: &v1.ListWorkspaceDirectoryData{
		Path: result.Path, Truncated: result.Truncated,
		Entries: mapSlice(result.Entries, func(entry *biz.WorkspaceEntry) *v1.WorkspaceEntry {
			return &v1.WorkspaceEntry{Name: entry.Name, Path: entry.Path, Kind: entry.Kind}
		}),
	}}, err), nil
}

// ReadWorkspaceFile provides preview data for a bounded text or image file.
func (h *Handler) ReadWorkspaceFile(ctx context.Context, req *connect.Request[v1.ReadWorkspaceFileRequest]) (*connect.Response[v1.ReadWorkspaceFileResponse], error) {
	msg := req.Msg
	result, err := h.service.ReadWorkspaceFile(ctx, msg.GetConversationId(), biz.WorkspaceAccess{Path: msg.GetPath(), GrantID: msg.GetGrantId()})
	return reply.Of(ctx, &v1.ReadWorkspaceFileResponse{Data: &v1.ReadWorkspaceFileData{
		Path: result.Path, MimeType: result.MIMEType, Content: result.Content, Truncated: result.Truncated,
	}}, err), nil
}

// LocateWorkspaceResource identifies an authorized file or folder without returning its bytes.
func (h *Handler) LocateWorkspaceResource(ctx context.Context, req *connect.Request[v1.LocateWorkspaceResourceRequest]) (*connect.Response[v1.LocateWorkspaceResourceResponse], error) {
	msg := req.Msg
	result, err := h.service.LocateWorkspaceResource(ctx, msg.GetConversationId(), biz.WorkspaceLookup{
		Path: msg.GetPath(), Kind: msg.GetKind(), Hints: msg.GetHints(), Incomplete: msg.GetIncomplete(),
	})
	response := &v1.LocateWorkspaceResourceData{Problem: result.Problem}
	if location := result.Location; location != nil {
		response.Location = &v1.GrantWorkspacePreviewData{
			GrantId: location.ID, Root: location.Root, Path: location.Path, Kind: location.Kind,
		}
	}
	return reply.Of(ctx, &v1.LocateWorkspaceResourceResponse{Data: response}, err), nil
}

// GrantWorkspacePreview records an explicitly selected desktop path under the owning conversation.
func (h *Handler) GrantWorkspacePreview(ctx context.Context, req *connect.Request[v1.GrantWorkspacePreviewRequest]) (*connect.Response[v1.GrantWorkspacePreviewResponse], error) {
	msg := req.Msg
	result, err := h.service.GrantWorkspacePreview(ctx, msg.GetConversationId(), msg.GetPath(), msg.GetKind())
	return reply.Of(ctx, &v1.GrantWorkspacePreviewResponse{Data: &v1.GrantWorkspacePreviewData{
		GrantId: result.ID, Root: result.Root, Path: result.Path, Kind: result.Kind,
	}}, err), nil
}

// ListResources pages persisted attachment and change references.
func (h *Handler) ListResources(ctx context.Context, req *connect.Request[v1.ListResourcesRequest]) (*connect.Response[v1.ListResourcesResponse], error) {
	msg := req.Msg
	values, err := h.service.ListResources(ctx, msg.GetConversationId(), msg.GetBeforeSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListResourcesResponse{Data: &v1.ListResourcesData{
		Entries: mapSlice(values.Entries, sessionResource), NextBefore: values.NextBefore, Incomplete: values.Incomplete,
	}}, err), nil
}

// ReadChange reads a particular provider-reported file revision.
func (h *Handler) ReadChange(ctx context.Context, req *connect.Request[v1.ReadChangeRequest]) (*connect.Response[v1.ReadChangeResponse], error) {
	msg := req.Msg
	value, err := h.service.ReadChange(ctx, msg.GetConversationId(), msg.GetSeq(), msg.GetIndex())
	return reply.Of(ctx, &v1.ReadChangeResponse{Data: &v1.ReadChangeData{
		Path: value.Path, MovePath: value.MovePath, Kind: string(value.Kind), Diff: value.Diff,
	}}, err), nil
}

// ListEvents serves the corresponding conversation operation.
func (h *Handler) ListEvents(ctx context.Context, req *connect.Request[v1.ListEventsRequest]) (*connect.Response[v1.ListEventsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListEvents(ctx, msg.GetConversationId(), msg.GetAfterSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListEventsResponse{Data: &v1.ListEventsData{Events: mapSlice(result.Events, event), LastSeq: result.LastSeq}}, err), nil
}

// GetQueue serves the corresponding conversation operation.
func (h *Handler) GetQueue(ctx context.Context, req *connect.Request[v1.GetQueueRequest]) (*connect.Response[v1.GetQueueResponse], error) {
	msg := req.Msg
	result, err := h.service.GetQueue(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.GetQueueResponse{Data: &v1.GetQueueData{Queue: queue(result.Queue), Submissions: mapSlice(result.Submissions, submission)}}, err), nil
}

// CreateConversation serves the corresponding conversation operation.
func (h *Handler) CreateConversation(ctx context.Context, req *connect.Request[v1.CreateConversationRequest]) (*connect.Response[v1.CreateConversationResponse], error) {
	msg := req.Msg
	result, err := h.service.CreateConversation(ctx, &biz.CreateInput{
		Provider: biz.Provider(msg.GetProvider()), Cwd: msg.GetCwd(), Settings: settingsPatch(msg.GetSettings()), RequestID: msg.GetClientRequestId(),
	})
	return reply.Of(ctx, &v1.CreateConversationResponse{Data: &v1.CreateConversationData{Conversation: summary(&result)}}, err), nil
}

// CreateSideConversation captures the selected source boundary and creates an independent session.
func (h *Handler) CreateSideConversation(ctx context.Context, req *connect.Request[v1.CreateSideConversationRequest]) (*connect.Response[v1.CreateSideConversationResponse], error) {
	msg := req.Msg
	input := &biz.CreateSideInput{
		SourceID: msg.GetSourceConversationId(), SourceTurnID: msg.GetSourceTurnId(), Quote: msg.GetQuote(),
		RequestID: msg.GetClientRequestId(),
	}
	if transfer := msg.GetQueueTransfer(); transfer != nil {
		input.QueueTransfer = &biz.SideQueueTransfer{SubmissionID: transfer.GetSubmissionId(), Revision: transfer.GetQueueRevision()}
	}
	result, err := h.service.CreateSideConversation(ctx, input)
	return reply.Of(ctx, &v1.CreateSideConversationResponse{Data: &v1.CreateSideConversationData{Conversation: summary(&result)}}, err), nil
}

// ForkConversation creates a native branch through a saved turn.
func (h *Handler) ForkConversation(ctx context.Context, req *connect.Request[v1.ForkConversationRequest]) (*connect.Response[v1.ForkConversationResponse], error) {
	msg := req.Msg
	result, err := h.service.ForkConversation(ctx, &biz.ForkInput{
		SourceID: msg.GetSourceConversationId(), SourceTurnID: msg.GetSourceTurnId(), RequestID: msg.GetClientRequestId(),
	})
	return reply.Of(ctx, &v1.ForkConversationResponse{Data: &v1.ForkConversationData{Conversation: summary(&result)}}, err), nil
}

// CompactConversation starts or finds a provider maintenance turn.
func (h *Handler) CompactConversation(ctx context.Context, req *connect.Request[v1.CompactConversationRequest]) (*connect.Response[v1.CompactConversationResponse], error) {
	msg := req.Msg
	turnID, err := h.service.CompactConversation(ctx, msg.GetConversationId(), msg.GetClientRequestId())
	return reply.Of(ctx, &v1.CompactConversationResponse{Data: &v1.CompactConversationData{TurnId: turnID}}, err), nil
}

// ListNativeHistory lists provider-native sessions and existing imports.
func (h *Handler) ListNativeHistory(ctx context.Context, req *connect.Request[v1.ListNativeHistoryRequest]) (*connect.Response[v1.ListNativeHistoryResponse], error) {
	msg := req.Msg
	page, err := h.service.ListNativeHistory(ctx, biz.Provider(msg.GetProvider()), msg.GetCursor())
	return reply.Of(ctx, &v1.ListNativeHistoryResponse{Data: &v1.ListNativeHistoryData{
		Candidates: mapSlice(page.Candidates, nativeCandidate), NextCursor: page.NextCursor,
	}}, err), nil
}

// ImportNativeHistory creates independent BatonAI sessions for the selected history entries.
func (h *Handler) ImportNativeHistory(ctx context.Context, req *connect.Request[v1.ImportNativeHistoryRequest]) (*connect.Response[v1.ImportNativeHistoryResponse], error) {
	msg := req.Msg
	outcomes, err := h.service.ImportNativeHistory(ctx, &biz.ImportBatch{
		Provider: biz.Provider(msg.GetProvider()), SourceIDs: msg.GetSourceIds(), ProjectID: msg.GetProjectId(),
	})
	return reply.Of(ctx, &v1.ImportNativeHistoryResponse{Data: &v1.ImportNativeHistoryData{
		Outcomes: mapSlice(outcomes, func(out *biz.ImportOutcome) *v1.ImportOutcome {
			return &v1.ImportOutcome{SourceId: out.SourceID, ConversationId: out.ConversationID, Status: out.Status, Message: out.Message}
		}),
	}}, err), nil
}

// UpdateConversation serves the corresponding conversation operation.
func (h *Handler) UpdateConversation(ctx context.Context, req *connect.Request[v1.UpdateConversationRequest]) (*connect.Response[v1.UpdateConversationResponse], error) {
	msg := req.Msg
	err := h.service.UpdateConversation(ctx, msg.GetConversationId(), biz.ConversationPatch{Title: msg.Title, Archived: msg.Archived, Pinned: msg.Pinned})
	return reply.Of(ctx, &v1.UpdateConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// MarkCompletionRead acknowledges a successful turn that the renderer displayed.
func (h *Handler) MarkCompletionRead(ctx context.Context, req *connect.Request[v1.MarkCompletionReadRequest]) (*connect.Response[v1.MarkCompletionReadResponse], error) {
	msg := req.Msg
	shown := msg.GetShown()
	err := h.service.MarkCompletionRead(ctx, msg.GetConversationId(), biz.CompletionPosition{TurnID: shown.GetTurnId(), Seq: shown.GetSeq()})
	return reply.Of(ctx, &v1.MarkCompletionReadResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateSettings serves the corresponding conversation operation.
func (h *Handler) UpdateSettings(ctx context.Context, req *connect.Request[v1.UpdateSettingsRequest]) (*connect.Response[v1.UpdateSettingsResponse], error) {
	msg := req.Msg
	err := h.service.UpdateSettings(ctx, msg.GetConversationId(), settingsPatch(msg.GetPatch()))
	return reply.Of(ctx, &v1.UpdateSettingsResponse{Data: &emptypb.Empty{}}, err), nil
}

// SaveProviderPermission stores a provider default and optionally applies it to the conversation.
func (h *Handler) SaveProviderPermission(ctx context.Context, req *connect.Request[v1.SaveProviderPermissionRequest]) (*connect.Response[v1.SaveProviderPermissionResponse], error) {
	msg := req.Msg
	err := h.service.SaveProviderPermission(ctx, msg.GetConversationId(), biz.ProviderPermission{
		Provider: biz.Provider(msg.GetProvider()), Mode: biz.PermissionMode(msg.GetPermissionMode()),
	})
	return reply.Of(ctx, &v1.SaveProviderPermissionResponse{Data: &emptypb.Empty{}}, err), nil
}

// SetDirectory serves the corresponding conversation operation.
func (h *Handler) SetDirectory(ctx context.Context, req *connect.Request[v1.SetDirectoryRequest]) (*connect.Response[v1.SetDirectoryResponse], error) {
	msg := req.Msg
	err := h.service.SetDirectory(ctx, msg.GetConversationId(), msg.GetCwd())
	return reply.Of(ctx, &v1.SetDirectoryResponse{Data: &emptypb.Empty{}}, err), nil
}

// DeleteConversation serves the corresponding conversation operation.
func (h *Handler) DeleteConversation(ctx context.Context, req *connect.Request[v1.DeleteConversationRequest]) (*connect.Response[v1.DeleteConversationResponse], error) {
	msg := req.Msg
	err := h.service.DeleteConversation(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.DeleteConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// Submit serves the corresponding conversation operation.
func (h *Handler) Submit(ctx context.Context, req *connect.Request[v1.SubmitRequest]) (*connect.Response[v1.SubmitResponse], error) {
	msg := req.Msg
	result, err := h.service.Submit(ctx, msg.GetConversationId(), biz.SubmitInput{Item: msg.GetItem(), RequestID: msg.GetClientRequestId()})
	return reply.Of(ctx, &v1.SubmitResponse{Data: submitResult(&result)}, err), nil
}

// Steer serves the corresponding conversation operation.
func (h *Handler) Steer(ctx context.Context, req *connect.Request[v1.SteerRequest]) (*connect.Response[v1.SteerResponse], error) {
	msg := req.Msg
	result, err := h.service.Steer(ctx, msg.GetConversationId(), msg.GetItem())
	return reply.Of(ctx, &v1.SteerResponse{Data: &v1.SteerData{Message: message(&result)}}, err), nil
}

// InterruptTurn serves the corresponding conversation operation.
func (h *Handler) InterruptTurn(ctx context.Context, req *connect.Request[v1.InterruptTurnRequest]) (*connect.Response[v1.InterruptTurnResponse], error) {
	msg := req.Msg
	err := h.service.InterruptTurn(ctx, msg.GetConversationId(), msg.GetTurnId())
	return reply.Of(ctx, &v1.InterruptTurnResponse{Data: &emptypb.Empty{}}, err), nil
}

// StopBackgroundTasks acknowledges a stop request for the selected conversation.
func (h *Handler) StopBackgroundTasks(ctx context.Context, req *connect.Request[v1.StopBackgroundTasksRequest]) (*connect.Response[v1.StopBackgroundTasksResponse], error) {
	err := h.service.StopBackgroundTasks(ctx, req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.StopBackgroundTasksResponse{Data: &emptypb.Empty{}}, err), nil
}

// AnswerInteraction serves the corresponding conversation operation.
func (h *Handler) AnswerInteraction(ctx context.Context, req *connect.Request[v1.AnswerInteractionRequest]) (*connect.Response[v1.AnswerInteractionResponse], error) {
	msg := req.Msg
	err := h.service.AnswerInteraction(ctx, msg.GetConversationId(), msg.GetInteractionId(), biz.InteractionStatus(msg.GetStatus()), msg.GetAnswer())
	return reply.Of(ctx, &v1.AnswerInteractionResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateQueue serves the corresponding conversation operation.
func (h *Handler) UpdateQueue(ctx context.Context, req *connect.Request[v1.UpdateQueueRequest]) (*connect.Response[v1.UpdateQueueResponse], error) {
	msg := req.Msg
	result, err := h.service.UpdateQueue(ctx, msg.GetConversationId(), &biz.QueueAction{
		Type: msg.GetAction(), SubmissionID: msg.GetSubmissionId(), Revision: msg.GetRevision(), SubmissionIDs: msg.GetSubmissionIds(),
		ExpectedTurnID: msg.GetExpectedTurnId(),
	})
	return reply.Of(ctx, &v1.UpdateQueueResponse{Data: &v1.UpdateQueueData{Queue: queue(result)}}, err), nil
}
