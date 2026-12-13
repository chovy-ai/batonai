// Package runtime adapts infra/agentrun validation and runtime skill discovery to the agent module's biz ports.
package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
)

// Adapter exposes provider launch validation and local runtime skill discovery from infra/agentrun.
type Adapter struct {
	runtime agentrun.Service
}

var (
	_ definition.LaunchValidator = (*Adapter)(nil)
	_ bizskill.RuntimeSkillProbe = (*Adapter)(nil)
)

// NewAdapter constructs an Adapter around infra/agentrun.
func NewAdapter(runtime agentrun.Service) *Adapter {
	return &Adapter{runtime: runtime}
}

// ValidateLaunch checks provider-specific CLI args and env overrides.
func (a *Adapter) ValidateLaunch(provider contract.Provider, args []string, env map[string]string) error {
	if err := a.runtime.ValidateLaunch(provider, &agentrun.Launch{Args: args, Env: env}); err != nil {
		return fmt.Errorf("validate provider launch: %w", err)
	}
	return nil
}

// ListRuntimeSkills discovers locally installed skills for the requested provider.
func (a *Adapter) ListRuntimeSkills(ctx context.Context, provider contract.Provider) ([]contract.RuntimeSkill, error) {
	skills, err := a.runtime.RuntimeSkills(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("runtime skills: %w: %w", agentrun.FailureCode(err), err)
	}
	return skills, nil
}
