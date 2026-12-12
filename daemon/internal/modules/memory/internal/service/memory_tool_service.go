package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// MemoryToolService serves the unauthenticated local MCP `memory_mark` RPC (M29).
type MemoryToolService struct {
	tools contract.ToolService
}

var _ daemonv1connect.MemoryToolServiceHandler = (*MemoryToolService)(nil)

// NewMemoryToolService constructs a MemoryToolService handler.
func NewMemoryToolService(tools contract.ToolService) *MemoryToolService {
	return &MemoryToolService{tools: tools}
}

// Route mounts MemoryToolService on the daemon Tools mux.
func (s *MemoryToolService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewMemoryToolServiceHandler(s, opts...)
}

// MarkMemory appends one uncertain-signal line to marks/<date>.md for the session's mounted store.
func (s *MemoryToolService) MarkMemory(
	ctx context.Context,
	req *connect.Request[v1.MarkMemoryRequest],
) (*connect.Response[v1.MarkMemoryResponse], error) {
	in := req.Msg
	res, err := s.tools.Mark(ctx, in.GetSessionId(), contract.OwnerKind(in.GetOwnerKind()), in.GetReason())
	return reply.Of(ctx, &v1.MarkMemoryResponse{
		Data: &v1.MarkMemoryData{
			Path: res.Path,
			Line: res.Line,
		},
	}, err), nil
}
