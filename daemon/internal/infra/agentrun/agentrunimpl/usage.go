package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/shared/errs"
)

type usageRuntime interface {
	readAccountUsage(context.Context, agentrun.Provider, agentrun.UsageScope, bool) (agentrun.AccountUsage, error)
}

// ReadUsage combines the saved native context measurement with current account quota data.
func (s *Sessions) ReadUsage(ctx context.Context, provider agentrun.Provider, id string, force bool) (agentrun.ProviderUsage, error) {
	if store.InWriteTx(ctx) {
		return agentrun.ProviderUsage{}, fmt.Errorf("read provider usage: %w", store.ErrInWriteTx)
	}
	var result agentrun.ProviderUsage
	var scope agentrun.UsageScope
	if id != "" {
		row, err := s.read(ctx, id)
		if err != nil {
			return result, err
		}
		if agentrun.Provider(row.Provider) != provider {
			return result, errs.ErrInvalidArgument
		}
		scope = agentrun.UsageScope{Cwd: row.Cwd, NativeRef: row.NativeRef.String}
		if value, available, err := s.latestContext(ctx, id); err != nil {
			return result, err
		} else if available {
			result.Context = &value
		}
	}
	if runtime, ok := s.runtime.(usageRuntime); ok {
		account, err := runtime.readAccountUsage(ctx, provider, scope, force)
		if err != nil {
			if ctx.Err() != nil {
				return result, fmt.Errorf("read provider quota: %w", ctx.Err())
			}
			s.logger.WarnContext(ctx, "provider quota unavailable", "provider", provider, "error", err)
			account.Unavailable = true
		}
		result.Account = account
	}
	if result.Context != nil && result.Context.LimitTokens == nil {
		if limit := result.Account.ModelLimits[result.Context.Model]; limit > 0 {
			result.Context.LimitTokens = &limit
		}
	}
	return result, nil
}

func (s *Sessions) latestContext(ctx context.Context, id string) (agentrun.ContextUsage, bool, error) {
	row, err := s.queries(ctx).LatestContextUsage(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return agentrun.ContextUsage{}, false, nil
	}
	if err != nil {
		return agentrun.ContextUsage{}, false, fmt.Errorf("read latest session context usage: %w", err)
	}
	out := agentrun.ContextUsage{UsedTokens: row.ContextTokens.Int64, Model: row.ContextModel.String}
	if row.ContextLimit.Valid {
		out.LimitTokens = &row.ContextLimit.Int64
	}
	return out, true, nil
}

func (m *Manager) readAccountUsage(ctx context.Context, provider agentrun.Provider, scope agentrun.UsageScope, force bool) (agentrun.AccountUsage, error) {
	configured, err := m.adapter(provider)
	if err != nil {
		return agentrun.AccountUsage{}, err
	}
	reader, ok := configured.(adapter.UsageReader)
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
