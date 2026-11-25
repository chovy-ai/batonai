package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// MemoryToolService serves session-authenticated memory tool RPCs called by the MCP bridge.
type MemoryToolService struct {
	memory *bizmemory.Manager
}

var _ daemonv1connect.MemoryToolServiceHandler = (*MemoryToolService)(nil)

// NewMemoryToolService constructs a MemoryToolService backed by memory.Manager.
func NewMemoryToolService(memory *bizmemory.Manager) *MemoryToolService {
	return &MemoryToolService{memory: memory}
}

// Route mounts MemoryToolService on the Connect mux.
func (s *MemoryToolService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewMemoryToolServiceHandler(s, opts...)
}

// List lists memory entries for the session's agent.
func (s *MemoryToolService) List(ctx context.Context, req *connect.Request[v1.ListRequest]) (*connect.Response[v1.ListResponse], error) {
	in := req.Msg
	value, err := s.memory.ListMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()})
	return reply.Of(ctx, &v1.ListResponse{Data: &v1.ListData{Entries: mapSlice(value, memoryEntry)}}, err), nil
}

// Read reads one memory entry for the session's agent.
func (s *MemoryToolService) Read(ctx context.Context, req *connect.Request[v1.ReadRequest]) (*connect.Response[v1.ReadResponse], error) {
	in := req.Msg
	value, err := s.memory.ReadMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetPath())
	return reply.Of(ctx, &v1.ReadResponse{Data: &v1.ReadData{Entry: memoryEntry(&value)}}, err), nil
}

// Search searches agent memory for the session's agent.
func (s *MemoryToolService) Search(ctx context.Context, req *connect.Request[v1.SearchRequest]) (*connect.Response[v1.SearchResponse], error) {
	in := req.Msg
	value, err := s.memory.SearchMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetQuery())
	return reply.Of(ctx, &v1.SearchResponse{Data: &v1.SearchData{Hits: mapSlice(value, memoryHit)}}, err), nil
}

// Write writes an agent memory entry for the session's agent.
func (s *MemoryToolService) Write(ctx context.Context, req *connect.Request[v1.WriteRequest]) (*connect.Response[v1.WriteResponse], error) {
	in := req.Msg
	value, err := s.memory.WriteMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, toolWrite(in.GetEntry()))
	return reply.Of(ctx, &v1.WriteResponse{Data: &v1.WriteData{Entry: memoryEntry(&value)}}, err), nil
}

// Delete moves an entry into trash for the session's agent.
func (s *MemoryToolService) Delete(ctx context.Context, req *connect.Request[v1.DeleteRequest]) (*connect.Response[v1.DeleteResponse], error) {
	in := req.Msg
	err := s.memory.DeleteMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: in.GetAgentSessionId(), Token: in.GetToken()}, in.GetPath())
	return reply.Of(ctx, &v1.DeleteResponse{}, err), nil
}
