//go:build dev

package main

import (
	"net/http"

	"connectrpc.com/connect"
	"connectrpc.com/grpcreflect"

	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl"
)

func devRoutes() []server.Route {
	reflector := grpcreflect.NewStaticReflector("batonai.daemon.v1.DaemonService")
	return []server.Route{func(opts ...connect.HandlerOption) (string, http.Handler) {
		return grpcreflect.NewHandlerV1(reflector, opts...)
	}}
}

type scenarioSource struct{ home, file string }

func (s scenarioSource) Scenario() (string, string) { return s.home, s.file }

// selectAgentProvider returns the provider chosen by daemon.json's dev section (decision D11),
// or nil when none is configured. Business modules will consume it once they exist.
func selectAgentProvider(cfg config.Values, paths home.Paths) agent.Provider {
	settings := cfg.DevSettings()
	if settings == nil || settings.AgentProvider != "scripted" {
		return nil
	}
	return agentimpl.New(scenarioSource{home: paths.Root, file: settings.Scenario})
}
