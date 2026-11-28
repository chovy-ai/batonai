// Package contract defines the catalog of provider runtimes and model capabilities.
package contract

import (
	"context"

	platform "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ErrUnsupportedProvider rejects unknown providers.
var ErrUnsupportedProvider = errs.New(205001, "unsupported_agent_provider", "unsupported agent provider")

// Provider is the platform provider kind used by the catalog.
type Provider = platform.Provider

// Model describes one model setting exposed by a provider.
type Model = platform.Model

// RuntimeReason explains why a provider runtime is unavailable.
type RuntimeReason = platform.RuntimeReason

// Supported provider identifiers re-exported for contract callers.
const (
	ProviderClaude      = platform.ProviderClaude
	ProviderCodex       = platform.ProviderCodex
	ProviderAntigravity = platform.ProviderAntigravity
	ProviderScripted    = platform.ProviderScripted
)

// Runtime reports a provider's availability, version and launch command.
type Runtime struct {
	Provider  Provider
	Available bool
	Version   string
	Command   string
	Reason    RuntimeReason
}

// RuntimeMCPServer is a read-only connection summary; credentials and native options stay in infra.
type RuntimeMCPServer struct {
	Name, Command, URL, Path string
	Args                     []string
}

// Service queries provider runtimes and models. Calls may perform bounded provider I/O.
type Service interface {
	ListProviders(context.Context) ([]Runtime, error)
	ListModels(context.Context, Provider) ([]Model, error)
	ListMCPServers(context.Context, Provider) ([]RuntimeMCPServer, error)
}
