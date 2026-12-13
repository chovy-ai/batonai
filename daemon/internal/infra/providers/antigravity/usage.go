package antigravity

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// ReadAccountUsage returns the account tier observed from ACP session metadata.
// ACP does not currently expose percentage rate-limit windows, so Unavailable is set to true.
func (a *Adapter) ReadAccountUsage(ctx context.Context, _ agentrun.UsageScope) (agentrun.AccountUsage, error) {
	a.mu.Lock()
	tier := a.tier
	a.mu.Unlock()
	if tier == "" {
		if _, err := a.Models(ctx); err == nil {
			a.mu.Lock()
			tier = a.tier
			a.mu.Unlock()
		}
	}
	return agentrun.AccountUsage{
		Plan:        tier,
		Unavailable: true,
	}, nil
}
