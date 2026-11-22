package agentrunimpl

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

// ListHistory lists local provider records without starting a prompt.
func (m *Manager) ListHistory(ctx context.Context, provider agentrun.Provider, cursor string) (agentrun.NativeHistoryPage, error) {
	history, err := m.history(provider)
	if err != nil {
		return agentrun.NativeHistoryPage{}, err
	}
	page, err := history.ListHistory(ctx, cursor)
	if err != nil {
		return page, fmt.Errorf("list %s history: %w", provider, err)
	}
	return page, nil
}

// ForkHistory creates and reads an independent provider history without sending a prompt.
func (m *Manager) ForkHistory(ctx context.Context, provider agentrun.Provider, id string) (agentrun.NativeHistory, error) {
	history, err := m.history(provider)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	content, err := history.ForkHistory(ctx, id)
	if err != nil {
		return content, fmt.Errorf("fork %s history: %w", provider, err)
	}
	return content, nil
}

func (m *Manager) history(provider agentrun.Provider) (adapter.History, error) {
	implementation, err := m.adapter(provider)
	if err != nil {
		return nil, err
	}
	reader, ok := implementation.(adapter.History)
	if !ok {
		return nil, fmt.Errorf("provider does not expose native history: %w", agentrun.ErrUnavailable)
	}
	return reader, nil
}
