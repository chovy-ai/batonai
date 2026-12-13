// Package service exposes Connect RPC services for agent memory management and session-scoped tools.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/memory"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// MemoryService serves user-facing agent memory management RPCs.
type MemoryService struct {
	memory *bizmemory.Manager
}

var _ daemonv1connect.AgentMemoryServiceHandler = (*MemoryService)(nil)

// NewMemoryService constructs a MemoryService backed by memory.Manager.
func NewMemoryService(memory *bizmemory.Manager) *MemoryService {
	return &MemoryService{memory: memory}
}

// Route mounts MemoryService on the Connect mux.
func (s *MemoryService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentMemoryServiceHandler(s, opts...)
}

// GetMemoryIndex returns the current MEMORY.md file and its directory.
func (s *MemoryService) GetMemoryIndex(ctx context.Context, req *connect.Request[v1.GetMemoryIndexRequest]) (*connect.Response[v1.GetMemoryIndexResponse], error) {
	value, err := s.memory.GetMemoryIndex(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.GetMemoryIndexResponse{Data: &v1.GetMemoryIndexData{Index: value.Index, Root: value.Root}}, err), nil
}

// ListMemory lists memory entries.
func (s *MemoryService) ListMemory(ctx context.Context, req *connect.Request[v1.ListMemoryRequest]) (*connect.Response[v1.ListMemoryResponse], error) {
	in := req.Msg
	value, err := s.memory.ListMemory(ctx, contract.MemoryAccess{AgentID: in.GetAgentId()})
	return reply.Of(ctx, &v1.ListMemoryResponse{Data: &v1.ListMemoryData{Entries: mapSlice(value, memoryEntry)}}, err), nil
}

// ReadMemory reads one memory entry.
func (s *MemoryService) ReadMemory(ctx context.Context, req *connect.Request[v1.ReadMemoryRequest]) (*connect.Response[v1.ReadMemoryResponse], error) {
	in := req.Msg
	value, err := s.memory.ReadMemory(ctx, contract.MemoryAccess{AgentID: in.GetAgentId()}, in.GetPath())
	return reply.Of(ctx, &v1.ReadMemoryResponse{Data: &v1.ReadMemoryData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// SearchMemory searches agent memory.
func (s *MemoryService) SearchMemory(ctx context.Context, req *connect.Request[v1.SearchMemoryRequest]) (*connect.Response[v1.SearchMemoryResponse], error) {
	in := req.Msg
	value, err := s.memory.SearchMemory(ctx, contract.MemoryAccess{AgentID: in.GetAgentId()}, in.GetQuery())
	return reply.Of(ctx, &v1.SearchMemoryResponse{Data: &v1.SearchMemoryData{Hits: mapSlice(value, memoryHit)}}, err), nil
}

// WriteMemory writes an agent memory entry.
func (s *MemoryService) WriteMemory(ctx context.Context, req *connect.Request[v1.WriteMemoryRequest]) (*connect.Response[v1.WriteMemoryResponse], error) {
	in := req.Msg
	value, err := s.memory.WriteMemory(ctx, contract.MemoryAccess{AgentID: in.GetAgentId()}, memoryWrite(in.GetEntry()))
	return reply.Of(ctx, &v1.WriteMemoryResponse{Data: &v1.WriteMemoryData{Entry: memoryEntry(&value)}}, err), nil
}

// WriteMemoryDocument saves edits to a Markdown memory document.
func (s *MemoryService) WriteMemoryDocument(ctx context.Context, req *connect.Request[v1.WriteMemoryDocumentRequest]) (*connect.Response[v1.WriteMemoryDocumentResponse], error) {
	in := req.Msg
	value, err := s.memory.WriteMemoryDocument(ctx, in.GetAgentId(), in.GetPath(), in.GetDocument(), expectedUpdatedAt(in.GetExpectedUpdatedAt()))
	return reply.Of(ctx, &v1.WriteMemoryDocumentResponse{Data: &v1.WriteMemoryDocumentData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// DeleteMemory moves an entry into trash.
func (s *MemoryService) DeleteMemory(ctx context.Context, req *connect.Request[v1.DeleteMemoryRequest]) (*connect.Response[v1.DeleteMemoryResponse], error) {
	in := req.Msg
	err := s.memory.DeleteMemory(ctx, contract.MemoryAccess{AgentID: in.GetAgentId()}, in.GetPath())
	return reply.Of(ctx, &v1.DeleteMemoryResponse{}, err), nil
}

// ListTrash lists deleted memory entries.
func (s *MemoryService) ListTrash(ctx context.Context, req *connect.Request[v1.ListTrashRequest]) (*connect.Response[v1.ListTrashResponse], error) {
	in := req.Msg
	value, err := s.memory.ListTrash(ctx, in.GetAgentId())
	return reply.Of(ctx, &v1.ListTrashResponse{Data: &v1.ListTrashData{Entries: mapSlice(value, trashEntry)}}, err), nil
}

// ReadTrash reads a deleted memory entry.
func (s *MemoryService) ReadTrash(ctx context.Context, req *connect.Request[v1.ReadTrashRequest]) (*connect.Response[v1.ReadTrashResponse], error) {
	in := req.Msg
	value, err := s.memory.ReadTrash(ctx, in.GetAgentId(), in.GetTrashPath())
	return reply.Of(ctx, &v1.ReadTrashResponse{Data: &v1.ReadTrashData{Entry: memoryDocumentEntry(&value)}}, err), nil
}

// RestoreMemory restores a memory entry.
func (s *MemoryService) RestoreMemory(ctx context.Context, req *connect.Request[v1.RestoreMemoryRequest]) (*connect.Response[v1.RestoreMemoryResponse], error) {
	in := req.Msg
	value, err := s.memory.RestoreMemory(ctx, in.GetAgentId(), in.GetTrashPath())
	return reply.Of(ctx, &v1.RestoreMemoryResponse{Data: &v1.RestoreMemoryData{Entry: memoryEntry(&value)}}, err), nil
}

// ClearMemory moves all active memory entries into trash.
func (s *MemoryService) ClearMemory(ctx context.Context, req *connect.Request[v1.ClearMemoryRequest]) (*connect.Response[v1.ClearMemoryResponse], error) {
	in := req.Msg
	err := s.memory.ClearMemory(ctx, in.GetAgentId())
	return reply.Of(ctx, &v1.ClearMemoryResponse{}, err), nil
}
