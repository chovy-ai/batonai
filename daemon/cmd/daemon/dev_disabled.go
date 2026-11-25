//go:build !dev

package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/antigravity"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/claude"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/codex"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

func devRoutes() []route.Connect { return nil }

// provideAdapters builds the production adapters; the scripted adapter exists only in dev builds.
func provideAdapters(cfg config.Values, _ home.Paths, procs *processimpl.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (agentrunimpl.Adapters, error) {
	agents := cfg.AgentSettings()
	return agentrunimpl.Adapters{
		agentrun.ProviderClaude:      claude.New(procs, clk, ids, agents.Claude, logger.With("module", "agent", "provider", agentrun.ProviderClaude)),
		agentrun.ProviderCodex:       codex.New(procs, clk, ids, agents.Codex, logger.With("module", "agent", "provider", agentrun.ProviderCodex)),
		agentrun.ProviderAntigravity: antigravity.New(procs, clk, ids, agents.Antigravity, logger.With("module", "agent", "provider", agentrun.ProviderAntigravity)),
	}, nil
}
