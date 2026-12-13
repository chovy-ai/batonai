package agentrunimpl

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

// GenerateTitle implements agentrun.Service. It returns an empty title when the provider has no
// title generator.
func (m *Manager) GenerateTitle(ctx context.Context, provider agentrun.Provider, model, text string) (string, error) {
	configured, err := m.adapter(provider)
	if err != nil {
		return "", fmt.Errorf("generate %s title: %w", provider, err)
	}
	generator, ok := configured.(adapterkit.TitleGenerator)
	if !ok {
		return "", nil
	}
	title, err := generator.GenerateTitle(ctx, model, text)
	if err != nil {
		return "", fmt.Errorf("generate %s title: %w", provider, err)
	}
	return title, nil
}
