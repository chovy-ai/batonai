package agent

import (
	"context"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// ToolHandler serves requests scoped by the calling agent session.
type ToolHandler struct{ service biz.MemoryService }

// List lists memory entries for the session's agent.
func (h *ToolHandler) List(ctx context.Context, req *connect.Request[v1.ListRequest]) (*connect.Response[v1.ListResponse], error) {
	in := req.Msg
	value, err := h.service.ListMemory(ctx, biz.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()})
	return reply.Of(ctx, &v1.ListResponse{Data: &v1.ListData{Entries: mapSlice(value, memoryEntry)}}, err), nil
}

// Read reads one memory entry for the session's agent.
func (h *ToolHandler) Read(ctx context.Context, req *connect.Request[v1.ReadRequest]) (*connect.Response[v1.ReadResponse], error) {
	in := req.Msg
	value, err := h.service.ReadMemory(ctx, biz.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetPath())
	return reply.Of(ctx, &v1.ReadResponse{Data: &v1.ReadData{Entry: memoryEntry(&value)}}, err), nil
}

// Search searches agent memory for the session's agent.
func (h *ToolHandler) Search(ctx context.Context, req *connect.Request[v1.SearchRequest]) (*connect.Response[v1.SearchResponse], error) {
	in := req.Msg
	value, err := h.service.SearchMemory(ctx, biz.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetQuery())
	return reply.Of(ctx, &v1.SearchResponse{Data: &v1.SearchData{Hits: mapSlice(value, memoryHit)}}, err), nil
}

// Write writes an agent memory entry for the session's agent.
func (h *ToolHandler) Write(ctx context.Context, req *connect.Request[v1.WriteRequest]) (*connect.Response[v1.WriteResponse], error) {
	in := req.Msg
	value, err := h.service.WriteMemory(ctx, biz.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, toolWrite(in.GetEntry()))
	return reply.Of(ctx, &v1.WriteResponse{Data: &v1.WriteData{Entry: memoryEntry(&value)}}, err), nil
}

// Delete moves an entry into trash for the session's agent.
func (h *ToolHandler) Delete(ctx context.Context, req *connect.Request[v1.DeleteRequest]) (*connect.Response[v1.DeleteResponse], error) {
	in := req.Msg
	err := h.service.DeleteMemory(ctx, biz.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetPath())
	return reply.Of(ctx, &v1.DeleteResponse{}, err), nil
}
