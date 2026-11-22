// Package system adapts daemon metadata and stream tickets to Connect RPC.
package system

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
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
func New(tickets ticket.Service, logger *slog.Logger) *Handler {
	return &Handler{info: info.Current(logger), tickets: tickets}
}

// Route registers the system service with the caller's Connect options.
func (h *Handler) Route(options ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDaemonServiceHandler(h, options...)
}

// GetInfo returns immutable process metadata.
func (h *Handler) GetInfo(ctx context.Context, _ *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
	in := h.info
	return reply.Of(ctx, &daemonv1.GetInfoResponse{Data: &daemonv1.GetInfoData{
		Info: &daemonv1.DaemonInfo{Version: in.Version, Pid: in.PID, Hostname: in.Hostname, StartedAt: timestamppb.New(in.StartedAt)},
	}}, nil), nil
}

// IssueStreamTicket issues one short-lived credential after RPC authentication.
func (h *Handler) IssueStreamTicket(ctx context.Context, _ *connect.Request[daemonv1.IssueStreamTicketRequest]) (*connect.Response[daemonv1.IssueStreamTicketResponse], error) {
	credential, err := h.tickets.Issue()
	message := &daemonv1.IssueStreamTicketResponse{}
	if err != nil {
		err = fmt.Errorf("issue stream ticket: %w", err)
	} else {
		message.Data = &daemonv1.IssueStreamTicketData{Ticket: credential}
	}
	response := reply.Of(ctx, message, err)
	response.Header().Set("Cache-Control", "no-store")
	return response, nil
}
