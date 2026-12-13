package agentrunimpl

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

// ReadUsage implements agentrun.Service. Account quota is cached per provider for a minute, or
// 15 seconds when force is set; a failed refresh returns the previous value marked stale.
func (m *Manager) ReadUsage(ctx context.Context, provider agentrun.Provider, scope agentrun.UsageScope, force bool) (agentrun.AccountUsage, error) {
	configured, err := m.adapter(provider)
	if err != nil {
		return agentrun.AccountUsage{}, err
	}
	reader, ok := configured.(adapterkit.UsageReader)
	if !ok {
		return agentrun.AccountUsage{}, nil
	}
	entry := m.cache.entry(provider)
	entry.accountMu.Lock()
	defer entry.accountMu.Unlock()
	key := ""
	if provider == agentrun.ProviderClaude {
		key = scope.NativeRef
	}
	previous, found := entry.accounts[key]
	ttl := time.Minute
	if force {
		ttl = 15 * time.Second
	}
	if found && previous.UpdatedAt != nil && m.clock.Now().Sub(*previous.UpdatedAt) < ttl && (!force || !previous.Stale) {
		return previous, nil
	}
	bounded, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	account, err := reader.ReadAccountUsage(bounded, scope)
	if err != nil {
		if !found {
			return agentrun.AccountUsage{}, fmt.Errorf("read %s provider usage: %w", provider, err)
		}
		m.logger.WarnContext(ctx, "refresh provider usage", "provider", provider, "error", err)
		previous.Stale = true
		entry.accounts[key] = previous
		return previous, nil
	}
	now := m.clock.Now()
	account.UpdatedAt = &now
	entry.saveUsage(key, account)
	return account, nil
}

func (e *kindCache) saveUsage(key string, usage agentrun.AccountUsage) {
	const maxCacheEntries = 32
	if e.accounts == nil {
		e.accounts = make(map[string]agentrun.AccountUsage)
	}
	if len(e.accounts) >= maxCacheEntries {
		var oldestKey string
		var oldest *time.Time
		for id, snapshot := range e.accounts {
			if oldest == nil || snapshot.UpdatedAt.Before(*oldest) {
				oldest, oldestKey = snapshot.UpdatedAt, id
			}
		}
		delete(e.accounts, oldestKey)
	}
	e.accounts[key] = usage
}
