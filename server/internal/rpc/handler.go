// Package rpc adapts the server domain services to Connect RPC.
package rpc

import (
	"context"

	"connectrpc.com/connect"
	"github.com/goforj/wire"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/server/internal/info"
	serverv1 "github.com/chovy-ai/batonai/shared/gen/batonai/server/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/server/v1/serverv1connect"
)

// Handler converts domain values to protocol values.
type Handler struct{ info info.Service }

var _ serverv1connect.ServerServiceHandler = (*Handler)(nil)

// New constructs the RPC adapter.
func New(service info.Service) *Handler { return &Handler{info: service} }

// GetInfo returns immutable process metadata.
func (h *Handler) GetInfo(ctx context.Context, _ *connect.Request[serverv1.GetInfoRequest]) (*connect.Response[serverv1.GetInfoResponse], error) {
	in := h.info.GetInfo()
	return reply(ctx, &serverv1.GetInfoResponse{Data: &serverv1.GetInfoData{
		Info: &serverv1.ServerInfo{Version: in.Version, Pid: in.PID, StartedAt: timestamppb.New(in.StartedAt)},
	}}, nil), nil
}

// ProviderSet binds the RPC adapter.
var ProviderSet = wire.NewSet(New, wire.Bind(new(serverv1connect.ServerServiceHandler), new(*Handler)))
