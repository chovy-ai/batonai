// Package httpserver defines the sandbox HTTP server and control endpoint contract.
package httpserver

import (
	"context"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

// Controller exposes sandbox lifecycle operations to SandboxService RPC handlers.
type Controller interface {
	GetStatus() (sandboxID, kind, version string, status runtime.Status)
	Drain(ctx context.Context) error
	Shutdown(ctx context.Context) error
	IsReady() bool
}

// Server serves authenticated SandboxService and kind-specific HTTP/WebSocket routes.
type Server interface {
	Start(ctx context.Context) error
	Addr() string
	Close(ctx context.Context) error
}
