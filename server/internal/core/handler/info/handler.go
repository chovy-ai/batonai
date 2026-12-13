// Package info implements the Kitex InfoService over the info module.
package info

import (
	"context"

	"google.golang.org/protobuf/types/known/timestamppb"

	infov1 "github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info/contract"
)

// Handler converts between proto and the module's types. It makes no decisions.
type Handler struct{ info contract.Service }

var _ infov1.InfoService = (*Handler)(nil)

// New returns the handler.
func New(info contract.Service) *Handler { return &Handler{info: info} }

// GetInfo returns the version and start time of this process.
func (h *Handler) GetInfo(context.Context, *infov1.GetInfoRequest) (*infov1.GetInfoResponse, error) {
	s := h.info.Get()
	return &infov1.GetInfoResponse{Info: &infov1.ServerInfo{Version: s.Version, StartedAt: timestamppb.New(s.StartedAt)}}, nil
}
