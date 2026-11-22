// Package providerimpl reads provider capabilities for the daemon.
package providerimpl

import (
	"context"
	"errors"
	"fmt"

	"github.com/goforj/wire"

	catalog "github.com/chovy-ai/batonai/daemon/internal/biz/provider"
	platform "github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Service reads the provider catalog from platform adapters.
type Service struct {
	runtime platform.Service
}

// ProviderSet binds the catalog contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(catalog.Service), new(*Service)))

// New assembles a catalog without running probes.
func New(runtime platform.Service) *Service { return &Service{runtime} }

// ListProviders returns availability for the supported providers.
func (s *Service) ListProviders(ctx context.Context) ([]catalog.Runtime, error) {
	providers := []catalog.Runtime{
		{Provider: platform.ProviderClaude, Command: "claude"},
		{Provider: platform.ProviderCodex, Command: "codex app-server"},
		{Provider: platform.ProviderScripted},
	}
	out := make([]catalog.Runtime, 0, len(providers))
	for _, provider := range providers {
		runtime, err := s.runtime.Probe(ctx, provider.Provider)
		if provider.Provider == platform.ProviderScripted && errors.Is(err, platform.ErrUnavailable) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("probe %s runtime: %w", provider.Provider, err)
		}
		provider.Available, provider.Version, provider.Reason = runtime.Available, runtime.Version, runtime.Reason
		out = append(out, provider)
	}
	return out, nil
}

// ListModels returns one provider's supported model settings.
func (s *Service) ListModels(ctx context.Context, provider platform.Provider) ([]platform.Model, error) {
	switch provider {
	case platform.ProviderClaude, platform.ProviderCodex, platform.ProviderScripted:
		models, err := s.runtime.Models(ctx, provider)
		if err != nil {
			return nil, fmt.Errorf("list %s models: %w: %w", provider, platform.FailureCode(err), err)
		}
		return models, nil
	default:
		return nil, catalog.ErrUnsupportedProvider
	}
}
