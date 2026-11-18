// Package rpc adapts the daemon domain services to Connect RPC.
package rpc

import (
	"context"

	"connectrpc.com/connect"
	"github.com/goforj/wire"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/info"
	"github.com/chovy-ai/batonai/daemon/internal/ticket"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler converts domain values to protocol values.
type Handler struct {
	info    info.Service
	tickets ticket.Service
}

var _ daemonv1connect.DaemonServiceHandler = (*Handler)(nil)

// New constructs the RPC adapter.
func New(service info.Service, tickets ticket.Service) *Handler {
	return &Handler{info: service, tickets: tickets}
}

// GetInfo returns immutable process metadata.
func (h *Handler) GetInfo(_ context.Context, _ *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
	in := h.info.GetInfo()
	return connect.NewResponse(&daemonv1.GetInfoResponse{Version: in.Version, Pid: in.PID, StartedAt: timestamppb.New(in.StartedAt)}), nil
}

// IssueStreamTicket issues one short-lived credential after RPC authentication.
func (h *Handler) IssueStreamTicket(_ context.Context, _ *connect.Request[daemonv1.IssueStreamTicketRequest]) (*connect.Response[daemonv1.IssueStreamTicketResponse], error) {
	credential, err := h.tickets.Issue()
	if err != nil {
		return nil, connect.NewError(connect.CodeInternal, err)
	}
	response := connect.NewResponse(&daemonv1.IssueStreamTicketResponse{Ticket: credential})
	response.Header().Set("Cache-Control", "no-store")
	return response, nil
}

// ProviderSet binds the RPC adapter.
var ProviderSet = wire.NewSet(New, wire.Bind(new(daemonv1connect.DaemonServiceHandler), new(*Handler)))
