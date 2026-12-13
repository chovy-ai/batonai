// Package service exposes Connect RPC handlers for read-only memory inspection, dreaming
// settings/runs, and the unauthenticated local memory_mark tool endpoint.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// MemoryService handles authenticated Connect requests from the desktop UI and CLI.
type MemoryService struct {
	browse contract.BrowseService
}

var _ daemonv1connect.MemoryServiceHandler = (*MemoryService)(nil)

// NewMemoryService constructs a MemoryService handler.
func NewMemoryService(browse contract.BrowseService) *MemoryService {
	return &MemoryService{browse: browse}
}

// Route mounts MemoryService on the Connect mux.
func (s *MemoryService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewMemoryServiceHandler(s, opts...)
}

// ListMemoryStores returns summaries of all local memory stores.
func (s *MemoryService) ListMemoryStores(
	ctx context.Context,
	_ *connect.Request[v1.ListMemoryStoresRequest],
) (*connect.Response[v1.ListMemoryStoresResponse], error) {
	stores, err := s.browse.ListStores(ctx)
	items := make([]*v1.MemoryStore, 0, len(stores))
	dreamingRunning := false
	for i := range stores {
		if stores[i].DreamingRunning {
			dreamingRunning = true
		}
		items = append(items, mapStoreSummary(&stores[i]))
	}
	return reply.Of(ctx, &v1.ListMemoryStoresResponse{Data: &v1.ListMemoryStoresData{
		Stores:          items,
		DreamingRunning: dreamingRunning,
	}}, err), nil
}

// ListMemoryFiles lists all files in one memory store's directory tree.
func (s *MemoryService) ListMemoryFiles(
	ctx context.Context,
	req *connect.Request[v1.ListMemoryFilesRequest],
) (*connect.Response[v1.ListMemoryFilesResponse], error) {
	in := req.Msg
	root, files, err := s.browse.ListFiles(ctx, contract.StoreRef{
		OwnerKind: contract.OwnerKind(in.GetOwnerKind()),
		OwnerID:   in.GetOwnerId(),
	})
	items := make([]*v1.MemoryFile, 0, len(files))
	for i := range files {
		f := &files[i]
		items = append(items, &v1.MemoryFile{
			Path:      f.Path,
			Size:      f.Size,
			UpdatedAt: timestamppb.New(f.UpdatedAt),
		})
	}
	return reply.Of(ctx, &v1.ListMemoryFilesResponse{Data: &v1.ListMemoryFilesData{Root: root, Files: items}}, err), nil
}

// ReadMemoryFile reads one file in a memory store.
func (s *MemoryService) ReadMemoryFile(
	ctx context.Context,
	req *connect.Request[v1.ReadMemoryFileRequest],
) (*connect.Response[v1.ReadMemoryFileResponse], error) {
	in := req.Msg
	file, err := s.browse.ReadFile(ctx, contract.StoreRef{
		OwnerKind: contract.OwnerKind(in.GetOwnerKind()),
		OwnerID:   in.GetOwnerId(),
	}, in.GetPath())
	var out *v1.MemoryFileContent
	if err == nil {
		out = &v1.MemoryFileContent{
			Path:      file.Path,
			Content:   file.Content,
			Size:      file.Size,
			UpdatedAt: timestamppb.New(file.UpdatedAt),
			Binary:    file.Binary,
		}
	}
	return reply.Of(ctx, &v1.ReadMemoryFileResponse{Data: &v1.ReadMemoryFileData{File: out}}, err), nil
}

// GetMemorySettings returns global dreaming settings.
func (s *MemoryService) GetMemorySettings(
	ctx context.Context,
	_ *connect.Request[v1.GetMemorySettingsRequest],
) (*connect.Response[v1.GetMemorySettingsResponse], error) {
	settings, err := s.browse.GetSettings(ctx)
	return reply.Of(ctx, &v1.GetMemorySettingsResponse{Data: &v1.GetMemorySettingsData{Settings: mapSettings(settings)}}, err), nil
}

// UpdateMemorySettings updates global dreaming settings.
func (s *MemoryService) UpdateMemorySettings(
	ctx context.Context,
	req *connect.Request[v1.UpdateMemorySettingsRequest],
) (*connect.Response[v1.UpdateMemorySettingsResponse], error) {
	in := req.Msg.GetSettings()
	updated, err := s.browse.UpdateSettings(ctx, contract.Settings{
		DreamingProvider:        in.GetDreamingProvider(),
		DreamingModel:           in.GetDreamingModel(),
		DreamingReasoningEffort: in.GetDreamingReasoningEffort(),
		DreamingHour:            in.GetDreamingHour(),
	})
	return reply.Of(ctx, &v1.UpdateMemorySettingsResponse{Data: &v1.UpdateMemorySettingsData{Settings: mapSettings(updated)}}, err), nil
}

// ListDreamingRuns returns dreaming run history for one memory store.
func (s *MemoryService) ListDreamingRuns(
	ctx context.Context,
	req *connect.Request[v1.ListDreamingRunsRequest],
) (*connect.Response[v1.ListDreamingRunsResponse], error) {
	in := req.Msg
	history, err := s.browse.ListDreamingRuns(ctx, contract.StoreRef{
		OwnerKind: contract.OwnerKind(in.GetOwnerKind()),
		OwnerID:   in.GetOwnerId(),
	})
	runs := make([]*v1.DreamingRun, 0, len(history.Runs))
	for i := range history.Runs {
		runs = append(runs, mapDreamingRun(&history.Runs[i]))
	}
	data := &v1.ListDreamingRunsData{Runs: runs}
	if history.LastCutoffAt != nil {
		data.LastCutoffAt = timestamppb.New(*history.LastCutoffAt)
	}
	return reply.Of(ctx, &v1.ListDreamingRunsResponse{Data: data}, err), nil
}

// RunDreaming enqueues dreaming for one store or all eligible stores.
func (s *MemoryService) RunDreaming(
	ctx context.Context,
	req *connect.Request[v1.RunDreamingRequest],
) (*connect.Response[v1.RunDreamingResponse], error) {
	in := req.Msg
	var ref *contract.StoreRef
	if in.GetOwnerKind() != "" || in.GetOwnerId() != "" {
		ref = &contract.StoreRef{
			OwnerKind: contract.OwnerKind(in.GetOwnerKind()),
			OwnerID:   in.GetOwnerId(),
		}
	}
	queued, err := s.browse.RunDreaming(ctx, ref)
	return reply.Of(ctx, &v1.RunDreamingResponse{Data: &v1.RunDreamingData{QueuedStores: queued}}, err), nil
}

func mapStoreSummary(st *contract.StoreSummary) *v1.MemoryStore {
	out := &v1.MemoryStore{
		OwnerKind:          string(st.OwnerKind),
		OwnerId:            st.OwnerID,
		Root:               st.Root,
		FileCount:          st.FileCount,
		TotalBytes:         st.TotalBytes,
		PendingNotes:       st.PendingNotes,
		PendingMarks:       st.PendingMarks,
		LastDreamingStatus: st.LastDreamingStatus,
		LastDreamingError:  st.LastDreamingError,
		DreamingRunning:    st.DreamingRunning,
	}
	if st.LastDreamingAt != nil {
		out.LastDreamingAt = timestamppb.New(*st.LastDreamingAt)
	}
	return out
}

func mapSettings(s contract.Settings) *v1.MemorySettings {
	return &v1.MemorySettings{
		DreamingProvider:        s.DreamingProvider,
		DreamingModel:           s.DreamingModel,
		DreamingReasoningEffort: s.DreamingReasoningEffort,
		DreamingHour:            s.DreamingHour,
	}
}

func mapDreamingRun(r *contract.DreamingRun) *v1.DreamingRun {
	out := &v1.DreamingRun{
		Id:               r.ID,
		StartedAt:        timestamppb.New(r.StartedAt),
		Status:           r.Status,
		NotesProcessed:   r.NotesProcessed,
		MarksProcessed:   r.MarksProcessed,
		SessionsExported: r.SessionsExported,
		Provider:         r.Provider,
		Model:            r.Model,
		Error:            r.Error,
	}
	if r.EndedAt != nil {
		out.EndedAt = timestamppb.New(*r.EndedAt)
	}
	return out
}
