// Package service provides the Connect RPC services for the agentconversation module.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/branch"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/importer"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/workspace"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// ConversationService exposes AgentConversationService RPC endpoints over the conversation subdomains.
type ConversationService struct {
	conversations *conversation.Manager
	queue         *queue.SubmissionQueue
	branches      *branch.Manager
	workspace     *workspace.ProjectCatalog
	importer      *importer.HistoryImporter
}

var _ daemonv1connect.AgentConversationServiceHandler = (*ConversationService)(nil)

// NewConversationService constructs a ConversationService bound to same-module biz objects.
func NewConversationService(
	conversations *conversation.Manager,
	q *queue.SubmissionQueue,
	branches *branch.Manager,
	ws *workspace.ProjectCatalog,
	imp *importer.HistoryImporter,
) *ConversationService {
	return &ConversationService{
		conversations: conversations,
		queue:         q,
		branches:      branches,
		workspace:     ws,
		importer:      imp,
	}
}

// Route mounts AgentConversationService.
func (s *ConversationService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentConversationServiceHandler(s, opts...)
}

// ListConversations serves the corresponding conversation operation.
func (s *ConversationService) ListConversations(ctx context.Context, req *connect.Request[v1.ListConversationsRequest]) (*connect.Response[v1.ListConversationsResponse], error) {
	msg := req.Msg
	result, err := s.conversations.ListConversations(ctx, msg.GetAfterListSeq())
	return reply.Of(ctx, &v1.ListConversationsResponse{Data: &v1.ListConversationsData{
		ListSeq: result.ListSeq, Conversations: mapSlice(result.Conversations, summary), Projects: mapSlice(result.Projects, folderProject),
		ProviderPermissions: mapSlice(result.ProviderPermissions, func(pref *contract.ProviderPermission) *v1.ProviderPermission {
			return &v1.ProviderPermission{Provider: string(pref.Provider), PermissionMode: string(pref.Mode)}
		}),
	}}, err), nil
}

// ReadUsage returns the latest context reading and sanitized local provider limits.
func (s *ConversationService) ReadUsage(ctx context.Context, req *connect.Request[v1.ReadUsageRequest]) (*connect.Response[v1.ReadUsageResponse], error) {
	msg := req.Msg
	result, err := s.conversations.ReadUsage(ctx, contract.Provider(msg.GetProvider()), msg.GetConversationId(), msg.GetForce())
	return reply.Of(ctx, &v1.ReadUsageResponse{Data: providerUsage(&result)}, err), nil
}

// AddFolderProject registers a directory in the local conversation list.
func (s *ConversationService) AddFolderProject(ctx context.Context, req *connect.Request[v1.AddFolderProjectRequest]) (*connect.Response[v1.AddFolderProjectResponse], error) {
	result, err := s.workspace.AddFolderProject(ctx, req.Msg.GetPath())
	return reply.Of(ctx, &v1.AddFolderProjectResponse{Data: &v1.AddFolderProjectData{Project: folderProject(&result)}}, err), nil
}

// GetConversation serves the corresponding conversation operation.
func (s *ConversationService) GetConversation(ctx context.Context, req *connect.Request[v1.GetConversationRequest]) (*connect.Response[v1.GetConversationResponse], error) {
	msg := req.Msg
	result, err := s.conversations.GetConversation(ctx, msg.GetConversationId(), msg.GetTurnLimit())
	return reply.Of(ctx, &v1.GetConversationResponse{Data: snapshot(&result)}, err), nil
}

// ListTurns serves the corresponding conversation operation.
func (s *ConversationService) ListTurns(ctx context.Context, req *connect.Request[v1.ListTurnsRequest]) (*connect.Response[v1.ListTurnsResponse], error) {
	msg := req.Msg
	result, err := s.conversations.ListTurns(ctx, msg.GetConversationId(), msg.GetBeforeIndex(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListTurnsResponse{Data: &v1.ListTurnsData{Turns: mapSlice(result.Turns, turnContent), HasOlderTurns: result.HasOlderTurns}}, err), nil
}

// GetTurnNavigation reads an indexed transcript page and its lightweight directory entries.
func (s *ConversationService) GetTurnNavigation(ctx context.Context, req *connect.Request[v1.GetTurnNavigationRequest]) (*connect.Response[v1.GetTurnNavigationResponse], error) {
	msg := req.Msg
	result, err := s.conversations.GetTurnNavigation(ctx, msg.GetConversationId(), contract.TurnNavigationQuery{
		BeforeIndex: msg.GetBeforeIndex(), AfterIndex: msg.GetAfterIndex(), AroundIndex: msg.GetAroundIndex(),
		IncludeTurns: msg.GetIncludeTurns(), Limit: msg.GetLimit(),
	})
	return reply.Of(ctx, &v1.GetTurnNavigationResponse{Data: turnNavigation(&result)}, err), nil
}

// ListWorkspaceDirectory returns paths relative to the conversation's working directory.
func (s *ConversationService) ListWorkspaceDirectory(ctx context.Context, req *connect.Request[v1.ListWorkspaceDirectoryRequest]) (*connect.Response[v1.ListWorkspaceDirectoryResponse], error) {
	msg := req.Msg
	result, err := s.workspace.ListWorkspaceDirectory(ctx, msg.GetConversationId(), contract.WorkspaceAccess{Path: msg.GetPath(), GrantID: msg.GetGrantId()})
	return reply.Of(ctx, &v1.ListWorkspaceDirectoryResponse{Data: &v1.ListWorkspaceDirectoryData{
		Path: result.Path, Truncated: result.Truncated,
		Entries: mapSlice(result.Entries, func(entry *contract.WorkspaceEntry) *v1.WorkspaceEntry {
			return &v1.WorkspaceEntry{Name: entry.Name, Path: entry.Path, Kind: entry.Kind}
		}),
	}}, err), nil
}

// ReadWorkspaceFile provides preview data for a bounded text or image file.
func (s *ConversationService) ReadWorkspaceFile(ctx context.Context, req *connect.Request[v1.ReadWorkspaceFileRequest]) (*connect.Response[v1.ReadWorkspaceFileResponse], error) {
	msg := req.Msg
	result, err := s.workspace.ReadWorkspaceFile(ctx, msg.GetConversationId(), contract.WorkspaceAccess{Path: msg.GetPath(), GrantID: msg.GetGrantId()})
	return reply.Of(ctx, &v1.ReadWorkspaceFileResponse{Data: &v1.ReadWorkspaceFileData{
		Path: result.Path, MimeType: result.MIMEType, Content: result.Content, Truncated: result.Truncated,
	}}, err), nil
}

// LocateWorkspaceResource identifies an authorized file or folder without returning its bytes.
func (s *ConversationService) LocateWorkspaceResource(ctx context.Context, req *connect.Request[v1.LocateWorkspaceResourceRequest]) (*connect.Response[v1.LocateWorkspaceResourceResponse], error) {
	msg := req.Msg
	result, err := s.workspace.LocateWorkspaceResource(ctx, msg.GetConversationId(), contract.WorkspaceLookup{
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
func (s *ConversationService) GrantWorkspacePreview(ctx context.Context, req *connect.Request[v1.GrantWorkspacePreviewRequest]) (*connect.Response[v1.GrantWorkspacePreviewResponse], error) {
	msg := req.Msg
	result, err := s.workspace.GrantWorkspacePreview(ctx, msg.GetConversationId(), msg.GetPath(), msg.GetKind())
	return reply.Of(ctx, &v1.GrantWorkspacePreviewResponse{Data: &v1.GrantWorkspacePreviewData{
		GrantId: result.ID, Root: result.Root, Path: result.Path, Kind: result.Kind,
	}}, err), nil
}

// ListResources pages persisted attachment and change references.
func (s *ConversationService) ListResources(ctx context.Context, req *connect.Request[v1.ListResourcesRequest]) (*connect.Response[v1.ListResourcesResponse], error) {
	msg := req.Msg
	values, err := s.conversations.ListResources(ctx, msg.GetConversationId(), msg.GetBeforeSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListResourcesResponse{Data: &v1.ListResourcesData{
		Entries: mapSlice(values.Entries, sessionResource), NextBefore: values.NextBefore, Incomplete: values.Incomplete,
	}}, err), nil
}

// ReadChange reads a particular provider-reported file revision.
func (s *ConversationService) ReadChange(ctx context.Context, req *connect.Request[v1.ReadChangeRequest]) (*connect.Response[v1.ReadChangeResponse], error) {
	msg := req.Msg
	value, err := s.conversations.ReadChange(ctx, msg.GetConversationId(), msg.GetSeq(), msg.GetIndex())
	return reply.Of(ctx, &v1.ReadChangeResponse{Data: &v1.ReadChangeData{
		Path: value.Path, MovePath: value.MovePath, Kind: string(value.Kind), Diff: value.Diff,
	}}, err), nil
}

// ListEvents serves the corresponding conversation operation.
func (s *ConversationService) ListEvents(ctx context.Context, req *connect.Request[v1.ListEventsRequest]) (*connect.Response[v1.ListEventsResponse], error) {
	msg := req.Msg
	result, err := s.conversations.ListEvents(ctx, msg.GetConversationId(), msg.GetAfterSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListEventsResponse{Data: &v1.ListEventsData{Events: mapSlice(result.Events, event), LastSeq: result.LastSeq}}, err), nil
}

// GetQueue serves the corresponding conversation operation.
func (s *ConversationService) GetQueue(ctx context.Context, req *connect.Request[v1.GetQueueRequest]) (*connect.Response[v1.GetQueueResponse], error) {
	msg := req.Msg
	result, err := s.queue.GetQueue(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.GetQueueResponse{Data: &v1.GetQueueData{Queue: queueProto(result.Queue), Submissions: mapSlice(result.Submissions, submission)}}, err), nil
}

// CreateConversation serves the corresponding conversation operation.
func (s *ConversationService) CreateConversation(ctx context.Context, req *connect.Request[v1.CreateConversationRequest]) (*connect.Response[v1.CreateConversationResponse], error) {
	msg := req.Msg
	result, err := s.conversations.CreateConversation(ctx, &contract.CreateInput{
		Provider: contract.Provider(msg.GetProvider()), Cwd: msg.GetCwd(), Settings: settingsPatch(msg.GetSettings()), RequestID: msg.GetClientRequestId(),
	})
	return reply.Of(ctx, &v1.CreateConversationResponse{Data: &v1.CreateConversationData{Conversation: summary(&result)}}, err), nil
}

// CreateSideConversation captures the selected source boundary and creates an independent session.
func (s *ConversationService) CreateSideConversation(ctx context.Context, req *connect.Request[v1.CreateSideConversationRequest]) (*connect.Response[v1.CreateSideConversationResponse], error) {
	msg := req.Msg
	input := &contract.CreateSideInput{
		SourceID: msg.GetSourceConversationId(), SourceTurnID: msg.GetSourceTurnId(), Quote: msg.GetQuote(),
		RequestID: msg.GetClientRequestId(),
	}
	if transfer := msg.GetQueueTransfer(); transfer != nil {
		input.QueueTransfer = &contract.SideQueueTransfer{SubmissionID: transfer.GetSubmissionId(), Revision: transfer.GetQueueRevision()}
	}
	result, err := s.branches.CreateSideConversation(ctx, input)
	return reply.Of(ctx, &v1.CreateSideConversationResponse{Data: &v1.CreateSideConversationData{Conversation: summary(&result)}}, err), nil
}

// ForkConversation creates a native branch through a saved turn.
func (s *ConversationService) ForkConversation(ctx context.Context, req *connect.Request[v1.ForkConversationRequest]) (*connect.Response[v1.ForkConversationResponse], error) {
	msg := req.Msg
	result, err := s.branches.ForkConversation(ctx, &contract.ForkInput{
		SourceID: msg.GetSourceConversationId(), SourceTurnID: msg.GetSourceTurnId(), RequestID: msg.GetClientRequestId(),
	})
	return reply.Of(ctx, &v1.ForkConversationResponse{Data: &v1.ForkConversationData{Conversation: summary(&result)}}, err), nil
}

// CompactConversation starts or finds a provider maintenance turn.
func (s *ConversationService) CompactConversation(ctx context.Context, req *connect.Request[v1.CompactConversationRequest]) (*connect.Response[v1.CompactConversationResponse], error) {
	msg := req.Msg
	turnID, err := s.branches.CompactConversation(ctx, msg.GetConversationId(), msg.GetClientRequestId())
	return reply.Of(ctx, &v1.CompactConversationResponse{Data: &v1.CompactConversationData{TurnId: turnID}}, err), nil
}

// ListNativeHistory lists provider-native sessions and existing imports.
func (s *ConversationService) ListNativeHistory(ctx context.Context, req *connect.Request[v1.ListNativeHistoryRequest]) (*connect.Response[v1.ListNativeHistoryResponse], error) {
	msg := req.Msg
	page, err := s.importer.ListNativeHistory(ctx, contract.Provider(msg.GetProvider()), msg.GetCursor())
	return reply.Of(ctx, &v1.ListNativeHistoryResponse{Data: &v1.ListNativeHistoryData{
		Candidates: mapSlice(page.Candidates, nativeCandidate), NextCursor: page.NextCursor,
	}}, err), nil
}

// ImportNativeHistory creates independent BatonAI sessions for the selected history entries.
func (s *ConversationService) ImportNativeHistory(ctx context.Context, req *connect.Request[v1.ImportNativeHistoryRequest]) (*connect.Response[v1.ImportNativeHistoryResponse], error) {
	msg := req.Msg
	outcomes, err := s.importer.ImportNativeHistory(ctx, &contract.ImportBatch{
		Provider: contract.Provider(msg.GetProvider()), SourceIDs: msg.GetSourceIds(), ProjectID: msg.GetProjectId(),
	})
	return reply.Of(ctx, &v1.ImportNativeHistoryResponse{Data: &v1.ImportNativeHistoryData{
		Outcomes: mapSlice(outcomes, func(out *contract.ImportOutcome) *v1.ImportOutcome {
			return &v1.ImportOutcome{SourceId: out.SourceID, ConversationId: out.ConversationID, Status: out.Status, Message: out.Message}
		}),
	}}, err), nil
}

// UpdateConversation serves the corresponding conversation operation.
func (s *ConversationService) UpdateConversation(ctx context.Context, req *connect.Request[v1.UpdateConversationRequest]) (*connect.Response[v1.UpdateConversationResponse], error) {
	msg := req.Msg
	err := s.conversations.UpdateConversation(ctx, msg.GetConversationId(), contract.ConversationPatch{Title: msg.Title, Archived: msg.Archived, Pinned: msg.Pinned})
	return reply.Of(ctx, &v1.UpdateConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// MarkCompletionRead acknowledges a successful turn that the renderer displayed.
func (s *ConversationService) MarkCompletionRead(ctx context.Context, req *connect.Request[v1.MarkCompletionReadRequest]) (*connect.Response[v1.MarkCompletionReadResponse], error) {
	msg := req.Msg
	shown := msg.GetShown()
	err := s.conversations.MarkCompletionRead(ctx, msg.GetConversationId(), contract.CompletionPosition{TurnID: shown.GetTurnId(), Seq: shown.GetSeq()})
	return reply.Of(ctx, &v1.MarkCompletionReadResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateSettings serves the corresponding conversation operation.
func (s *ConversationService) UpdateSettings(ctx context.Context, req *connect.Request[v1.UpdateSettingsRequest]) (*connect.Response[v1.UpdateSettingsResponse], error) {
	msg := req.Msg
	err := s.conversations.UpdateSettings(ctx, msg.GetConversationId(), settingsPatch(msg.GetPatch()))
	return reply.Of(ctx, &v1.UpdateSettingsResponse{Data: &emptypb.Empty{}}, err), nil
}

// SaveProviderPermission stores a provider default and optionally applies it to the conversation.
func (s *ConversationService) SaveProviderPermission(ctx context.Context, req *connect.Request[v1.SaveProviderPermissionRequest]) (*connect.Response[v1.SaveProviderPermissionResponse], error) {
	msg := req.Msg
	err := s.workspace.SaveProviderPermission(ctx, msg.GetConversationId(), contract.ProviderPermission{
		Provider: contract.Provider(msg.GetProvider()), Mode: contract.PermissionMode(msg.GetPermissionMode()),
	})
	return reply.Of(ctx, &v1.SaveProviderPermissionResponse{Data: &emptypb.Empty{}}, err), nil
}

// SetDirectory serves the corresponding conversation operation.
func (s *ConversationService) SetDirectory(ctx context.Context, req *connect.Request[v1.SetDirectoryRequest]) (*connect.Response[v1.SetDirectoryResponse], error) {
	msg := req.Msg
	err := s.conversations.SetDirectory(ctx, msg.GetConversationId(), msg.GetCwd())
	return reply.Of(ctx, &v1.SetDirectoryResponse{Data: &emptypb.Empty{}}, err), nil
}

// DeleteConversation serves the corresponding conversation operation.
func (s *ConversationService) DeleteConversation(ctx context.Context, req *connect.Request[v1.DeleteConversationRequest]) (*connect.Response[v1.DeleteConversationResponse], error) {
	msg := req.Msg
	err := s.conversations.DeleteConversation(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.DeleteConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// Submit serves the corresponding conversation operation.
func (s *ConversationService) Submit(ctx context.Context, req *connect.Request[v1.SubmitRequest]) (*connect.Response[v1.SubmitResponse], error) {
	msg := req.Msg
	result, err := s.queue.Submit(ctx, msg.GetConversationId(), contract.SubmitInput{Item: msg.GetItem(), RequestID: msg.GetClientRequestId()})
	return reply.Of(ctx, &v1.SubmitResponse{Data: submitResult(&result)}, err), nil
}

// Steer serves the corresponding conversation operation.
func (s *ConversationService) Steer(ctx context.Context, req *connect.Request[v1.SteerRequest]) (*connect.Response[v1.SteerResponse], error) {
	msg := req.Msg
	result, err := s.queue.Steer(ctx, msg.GetConversationId(), msg.GetItem())
	return reply.Of(ctx, &v1.SteerResponse{Data: &v1.SteerData{Message: message(&result)}}, err), nil
}

// InterruptTurn serves the corresponding conversation operation.
func (s *ConversationService) InterruptTurn(ctx context.Context, req *connect.Request[v1.InterruptTurnRequest]) (*connect.Response[v1.InterruptTurnResponse], error) {
	msg := req.Msg
	err := s.queue.InterruptTurn(ctx, msg.GetConversationId(), msg.GetTurnId())
	return reply.Of(ctx, &v1.InterruptTurnResponse{Data: &emptypb.Empty{}}, err), nil
}

// StopBackgroundTasks acknowledges a stop request for the selected conversation.
func (s *ConversationService) StopBackgroundTasks(ctx context.Context, req *connect.Request[v1.StopBackgroundTasksRequest]) (*connect.Response[v1.StopBackgroundTasksResponse], error) {
	err := s.conversations.StopBackgroundTasks(ctx, req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.StopBackgroundTasksResponse{Data: &emptypb.Empty{}}, err), nil
}

// AnswerInteraction serves the corresponding conversation operation.
func (s *ConversationService) AnswerInteraction(ctx context.Context, req *connect.Request[v1.AnswerInteractionRequest]) (*connect.Response[v1.AnswerInteractionResponse], error) {
	msg := req.Msg
	err := s.queue.AnswerInteraction(ctx, msg.GetConversationId(), msg.GetInteractionId(), contract.InteractionStatus(msg.GetStatus()), msg.GetAnswer())
	return reply.Of(ctx, &v1.AnswerInteractionResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateQueue serves the corresponding conversation operation.
func (s *ConversationService) UpdateQueue(ctx context.Context, req *connect.Request[v1.UpdateQueueRequest]) (*connect.Response[v1.UpdateQueueResponse], error) {
	msg := req.Msg
	result, err := s.queue.UpdateQueue(ctx, msg.GetConversationId(), &contract.QueueAction{
		Type: msg.GetAction(), SubmissionID: msg.GetSubmissionId(), Revision: msg.GetRevision(), SubmissionIDs: msg.GetSubmissionIds(),
		ExpectedTurnID: msg.GetExpectedTurnId(), Item: msg.GetItem(),
	})
	return reply.Of(ctx, &v1.UpdateQueueResponse{Data: &v1.UpdateQueueData{Queue: queueProto(result)}}, err), nil
}
