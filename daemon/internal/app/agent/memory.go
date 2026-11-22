package agent

import (
	"context"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// GetMemoryIndex returns the current MEMORY.md file and its directory.
func (h *Handler) GetMemoryIndex(ctx context.Context, req *connect.Request[v1.GetMemoryIndexRequest]) (*connect.Response[v1.GetMemoryIndexResponse], error) {
	value, err := h.service.GetMemoryIndex(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.GetMemoryIndexResponse{Data: &v1.GetMemoryIndexData{Index: value.Index, Root: value.Root}}, err), nil
}

// ListMemory lists memory entries.
func (h *Handler) ListMemory(ctx context.Context, req *connect.Request[v1.ListMemoryRequest]) (*connect.Response[v1.ListMemoryResponse], error) {
	in := req.Msg
	value, err := h.service.ListMemory(ctx, biz.MemoryAccess{AgentID: in.GetAgentId()})
	return reply.Of(ctx, &v1.ListMemoryResponse{Data: &v1.ListMemoryData{Entries: mapSlice(value, memoryEntry)}}, err), nil
}

// ReadMemory reads one memory entry.
func (h *Handler) ReadMemory(ctx context.Context, req *connect.Request[v1.ReadMemoryRequest]) (*connect.Response[v1.ReadMemoryResponse], error) {
	in := req.Msg
	value, err := h.service.ReadMemory(ctx, biz.MemoryAccess{AgentID: in.GetAgentId()}, in.GetPath())
	return reply.Of(ctx, &v1.ReadMemoryResponse{Data: &v1.ReadMemoryData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// SearchMemory searches agent memory.
func (h *Handler) SearchMemory(ctx context.Context, req *connect.Request[v1.SearchMemoryRequest]) (*connect.Response[v1.SearchMemoryResponse], error) {
	in := req.Msg
	value, err := h.service.SearchMemory(ctx, biz.MemoryAccess{AgentID: in.GetAgentId()}, in.GetQuery())
	return reply.Of(ctx, &v1.SearchMemoryResponse{Data: &v1.SearchMemoryData{Hits: mapSlice(value, memoryHit)}}, err), nil
}

// WriteMemory writes an agent memory entry.
func (h *Handler) WriteMemory(ctx context.Context, req *connect.Request[v1.WriteMemoryRequest]) (*connect.Response[v1.WriteMemoryResponse], error) {
	in := req.Msg
	value, err := h.service.WriteMemory(ctx, biz.MemoryAccess{AgentID: in.GetAgentId()}, memoryWrite(in.GetEntry()))
	return reply.Of(ctx, &v1.WriteMemoryResponse{Data: &v1.WriteMemoryData{Entry: memoryEntry(&value)}}, err), nil
}

// WriteMemoryDocument saves edits to a Markdown memory document.
func (h *Handler) WriteMemoryDocument(ctx context.Context, req *connect.Request[v1.WriteMemoryDocumentRequest]) (*connect.Response[v1.WriteMemoryDocumentResponse], error) {
	in := req.Msg
	value, err := h.service.WriteMemoryDocument(ctx, in.GetAgentId(), in.GetPath(), in.GetDocument(), expectedUpdatedAt(in.GetExpectedUpdatedAt()))
	return reply.Of(ctx, &v1.WriteMemoryDocumentResponse{Data: &v1.WriteMemoryDocumentData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// DeleteMemory moves an entry into trash.
func (h *Handler) DeleteMemory(ctx context.Context, req *connect.Request[v1.DeleteMemoryRequest]) (*connect.Response[v1.DeleteMemoryResponse], error) {
	in := req.Msg
	err := h.service.DeleteMemory(ctx, biz.MemoryAccess{AgentID: in.GetAgentId()}, in.GetPath())
	return reply.Of(ctx, &v1.DeleteMemoryResponse{}, err), nil
}

// ListTrash lists deleted memory entries.
func (h *Handler) ListTrash(ctx context.Context, req *connect.Request[v1.ListTrashRequest]) (*connect.Response[v1.ListTrashResponse], error) {
	in := req.Msg
	value, err := h.service.ListTrash(ctx, in.GetAgentId())
	return reply.Of(ctx, &v1.ListTrashResponse{Data: &v1.ListTrashData{Entries: mapSlice(value, trashEntry)}}, err), nil
}

// ReadTrash reads a deleted memory entry.
func (h *Handler) ReadTrash(ctx context.Context, req *connect.Request[v1.ReadTrashRequest]) (*connect.Response[v1.ReadTrashResponse], error) {
	in := req.Msg
	value, err := h.service.ReadTrash(ctx, in.GetAgentId(), in.GetTrashPath())
	return reply.Of(ctx, &v1.ReadTrashResponse{Data: &v1.ReadTrashData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// RestoreMemory restores a memory entry.
func (h *Handler) RestoreMemory(ctx context.Context, req *connect.Request[v1.RestoreMemoryRequest]) (*connect.Response[v1.RestoreMemoryResponse], error) {
	in := req.Msg
	value, err := h.service.RestoreMemory(ctx, in.GetAgentId(), in.GetTrashPath())
	return reply.Of(ctx, &v1.RestoreMemoryResponse{Data: &v1.RestoreMemoryData{Entry: memoryEntry(&value)}}, err), nil
}

// ClearMemory moves all active memory entries into trash.
func (h *Handler) ClearMemory(ctx context.Context, req *connect.Request[v1.ClearMemoryRequest]) (*connect.Response[v1.ClearMemoryResponse], error) {
	in := req.Msg
	err := h.service.ClearMemory(ctx, in.GetAgentId())
	return reply.Of(ctx, &v1.ClearMemoryResponse{}, err), nil
}
