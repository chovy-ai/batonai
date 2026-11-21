// Package agent adapts local agent and skill definitions to Connect RPCs.
package agent

import (
	"net/http"

	"connectrpc.com/connect"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler serves the agent and skill contracts.
type Handler struct{ service biz.Service }

// New assembles both services.
func New(service biz.Service) *Handler { return &Handler{service} }

// AgentRoute mounts AgentService.
func (h *Handler) AgentRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentServiceHandler(h, opts...)
}

// SkillRoute mounts SkillService.
func (h *Handler) SkillRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewSkillServiceHandler(h, opts...)
}
