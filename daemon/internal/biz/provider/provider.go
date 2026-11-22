// Package provider defines the catalog of provider runtimes and model capabilities.
package provider

import (
	"context"

	platform "github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ErrUnsupportedProvider rejects unknown providers.
var ErrUnsupportedProvider = errs.New(205001, "unsupported_agent_provider", "unsupported agent provider")

// Provider is the platform provider kind used by the catalog.
type Provider = platform.Provider

// Runtime reports a provider's availability, version and launch command.
type Runtime struct {
	Provider  platform.Provider
	Available bool
	Version   string
	Command   string
	Reason    platform.RuntimeReason
}

// Service queries provider runtimes and models. Calls may perform bounded provider I/O.
type Service interface {
	ListProviders(context.Context) ([]Runtime, error)
	ListModels(context.Context, platform.Provider) ([]platform.Model, error)
}
