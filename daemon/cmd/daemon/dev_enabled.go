//go:build dev

package main

import (
	"fmt"
	"log/slog"
	"net/http"

	"connectrpc.com/connect"
	"connectrpc.com/grpcreflect"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/antigravity"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/claude"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/codex"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/scripted"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

func devRoutes() []route.Connect {
	reflector := grpcreflect.NewStaticReflector(
		"batonai.daemon.v1.DaemonService",
		"batonai.daemon.v1.ProviderService",
		"batonai.daemon.v1.AgentConversationService",
		"batonai.daemon.v1.AgentService",
		"batonai.daemon.v1.SkillService",
		"batonai.daemon.v1.AgentMemoryService",
		"batonai.daemon.v1.MemoryToolService",
		"batonai.daemon.v1.DelegationService",
		"batonai.daemon.v1.DelegationToolService",
		"batonai.daemon.v1.FileService",
	)
	return []route.Connect{func(opts ...connect.HandlerOption) (string, http.Handler) {
		return grpcreflect.NewHandlerV1(reflector, opts...)
	}}
}

type scenarioSource struct{ home, file string }

func (s scenarioSource) Scenario() (string, string) { return s.home, s.file }

// provideAdapters builds all three adapters in dev. The scripted adapter is chosen by
// daemon.json's dev.agent_provider = "scripted" (decision D11) when set.
func provideAdapters(cfg config.Values, paths home.Paths, procs *processimpl.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (agentrunimpl.Adapters, error) {
	agents := cfg.AgentSettings()
	adapters := agentrunimpl.Adapters{
		agentrun.ProviderClaude:      claude.New(procs, clk, ids, agents.Claude, logger.With("module", "agent", "provider", agentrun.ProviderClaude)),
		agentrun.ProviderCodex:       codex.New(procs, clk, ids, agents.Codex, logger.With("module", "agent", "provider", agentrun.ProviderCodex)),
		agentrun.ProviderAntigravity: antigravity.New(procs, clk, ids, agents.Antigravity, logger.With("module", "agent", "provider", agentrun.ProviderAntigravity)),
	}
	settings := cfg.DevSettings()
	if settings != nil && settings.AgentProvider == "scripted" {
		src := scenarioSource{home: paths.Root, file: settings.Scenario}
		replay, err := scripted.New(src, clk, ids, logger.With("module", "agent", "provider", agentrun.ProviderScripted))
		if err != nil {
			return nil, fmt.Errorf("load scripted adapter: %w", err)
		}
		adapters[agentrun.ProviderScripted] = replay
	}
	return adapters, nil
}
