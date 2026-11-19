// Package system adapts daemon metadata and stream tickets to Connect RPC.
package system

import (
	"context"
	"fmt"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/infra/info"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler converts domain values to protocol values.
type Handler struct {
	info    info.Snapshot
	tickets ticket.Service
}

var _ daemonv1connect.DaemonServiceHandler = (*Handler)(nil)

// New constructs the RPC adapter.
func New(tickets ticket.Service) *Handler {
	return &Handler{info: info.Current(), tickets: tickets}
}

// Route registers the system service with the caller's Connect options.
func (h *Handler) Route(options ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDaemonServiceHandler(h, options...)
}

// GetInfo returns immutable process metadata.
func (h *Handler) GetInfo(_ context.Context, _ *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
	in := h.info
	return connect.NewResponse(&daemonv1.GetInfoResponse{Version: in.Version, Pid: in.PID, StartedAt: timestamppb.New(in.StartedAt)}), nil
}

// IssueStreamTicket issues one short-lived credential after RPC authentication.
func (h *Handler) IssueStreamTicket(_ context.Context, _ *connect.Request[daemonv1.IssueStreamTicketRequest]) (*connect.Response[daemonv1.IssueStreamTicketResponse], error) {
	credential, err := h.tickets.Issue()
	if err != nil {
		return nil, fmt.Errorf("issue stream ticket: %w", err)
	}
	response := connect.NewResponse(&daemonv1.IssueStreamTicketResponse{Ticket: credential})
	response.Header().Set("Cache-Control", "no-store")
	return response, nil
}
