//go:build dev

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"connectrpc.com/connect"
	"connectrpc.com/grpcreflect"

	"github.com/chovy-ai/batonai/daemon/internal/app/scenario"
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

func devRoutes() []server.Route {
	reflector := grpcreflect.NewStaticReflector("batonai.daemon.v1.DaemonService")
	return []server.Route{func(opts ...connect.HandlerOption) (string, http.Handler) {
		return grpcreflect.NewHandlerV1(reflector, opts...)
	}}
}

type scenarioSource struct{ home, file string }

func (s scenarioSource) Scenario() (string, string) { return s.home, s.file }

func devUnits(cfg config.Values, paths home.Paths, hub stream.Hub) []lifecycle.Unit {
	settings := cfg.DevSettings()
	if settings == nil || settings.AgentProvider != "scripted" {
		return nil
	}
	provider := agentimpl.New(scenarioSource{home: paths.Root, file: settings.Scenario})
	return []lifecycle.Unit{{Name: "scenario", Service: scenario.New(replayScenario(provider), hub)}}
}

func replayScenario(provider agent.Provider) scenario.Replay {
	return func(ctx context.Context, receive func([]byte) error) error {
		return provider.Run(ctx, agent.SinkFunc(func(_ context.Context, event agent.Event) error {
			payload, err := json.Marshal(event)
			if err != nil {
				return fmt.Errorf("encode dev scenario event: %w", err)
			}
			return receive(payload)
		}))
	}
}
