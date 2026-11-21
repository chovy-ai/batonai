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

// MemoryRoute mounts the local user's memory service.
func (h *Handler) MemoryRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentMemoryServiceHandler(h, opts...)
}

// SessionRoute mounts the managed agent session service.
func (h *Handler) SessionRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentSessionServiceHandler(h, opts...)
}

// MemoryToolRoute mounts the session-authenticated memory tools.
func (h *Handler) MemoryToolRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewMemoryToolServiceHandler(&ToolHandler{service: h.service}, opts...)
}
