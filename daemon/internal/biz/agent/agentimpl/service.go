// Package agentimpl reads provider capabilities for the daemon.
package agentimpl

import (
	"context"
	"errors"
	"fmt"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	platform "github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Service reads the agent catalog from platform adapters.
type Service struct {
	agents platform.Service
}

// ProviderSet binds the catalog contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(agent.Service), new(*Service)))

// New assembles a catalog without running probes.
func New(agents platform.Service) *Service { return &Service{agents} }

// ListAgents returns availability for the supported providers.
func (s *Service) ListAgents(ctx context.Context) ([]agent.Runtime, error) {
	providers := []platform.Provider{platform.ProviderClaude, platform.ProviderCodex, platform.ProviderScripted}
	out := make([]agent.Runtime, 0, len(providers))
	for _, provider := range providers {
		runtime, err := s.agents.Probe(ctx, provider)
		if provider == platform.ProviderScripted && errors.Is(err, platform.ErrUnavailable) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("probe %s runtime: %w", provider, err)
		}
		out = append(out, agent.Runtime{Provider: provider, Available: runtime.Available, Version: runtime.Version, Reason: runtime.Reason})
	}
	return out, nil
}

// ListModels returns one provider's supported model settings.
func (s *Service) ListModels(ctx context.Context, provider platform.Provider) ([]platform.Model, error) {
	switch provider {
	case platform.ProviderClaude, platform.ProviderCodex, platform.ProviderScripted:
		models, err := s.agents.Models(ctx, provider)
		if err != nil {
			return nil, fmt.Errorf("list %s models: %w: %w", provider, platform.FailureCode(err), err)
		}
		return models, nil
	default:
		return nil, agent.ErrUnsupportedProvider
	}
}
