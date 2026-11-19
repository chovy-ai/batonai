//go:build dev

package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

func TestDevBuildSelectsScriptedProvider(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	scenario := `[{"output":"hello"},{"approval_request":{"tool":"fixture"}},{"exit":{"code":0}}]`
	if err := os.WriteFile(filepath.Join(root, "s.json"), []byte(scenario), 0o600); err != nil {
		t.Fatal(err)
	}
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		data   string
		events int
	}{
		{`{}`, -1},
		{`{"dev":{"agentProvider":"scripted","scenario":"s.json"}}`, 3},
	} {
		cfg, err := config.Resolve(flags, "test-token", "tls", []byte(tc.data))
		if err != nil {
			t.Fatal(err)
		}
		provider := selectAgentProvider(cfg, home.Paths{Root: root})
		if tc.events < 0 {
			if provider != nil {
				t.Fatal("provider selected without configuration")
			}
			continue
		}
		var events []agent.Event
		err = provider.Run(t.Context(), agent.SinkFunc(func(_ context.Context, e agent.Event) error {
			events = append(events, e)
			return nil
		}))
		if err != nil || len(events) != tc.events || events[2].Exit == nil {
			t.Fatalf("scripted run = %d events, %v", len(events), err)
		}
	}
	if len(devRoutes()) != 1 {
		t.Fatal("dev build lacks the reflection route")
	}
}
