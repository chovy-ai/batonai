//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const devScenario = `{
  "version": 1,
  "runtime": {"available": true, "version": "scripted-1"},
  "start": {"native_ref": "scripted:s1"},
  "turns": [{"match": {"text_contains": "hello"}, "steps": [
    {"emit": "turn.started", "turn_ref": "t1"},
    {"emit": "item.started", "item": {"item_id": "a1", "kind": "assistant_text"}},
    {"emit": "item.completed", "item": {"item_id": "a1", "text": "Hello"}},
    {"emit": "turn.completed", "status": "completed"}
  ]}]
}`

type eventLog struct {
	mu     sync.Mutex
	events []agentrun.Event
	ended  chan struct{}
}

func (l *eventLog) OnEvent(_ context.Context, ev *agentrun.Event) error {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.events = append(l.events, *ev)
	if ev.Type == agentrun.EventTurnCompleted {
		close(l.ended)
	}
	return nil
}

func TestDevBuildSelectsScriptedAdapter(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "s.json"), []byte(devScenario), 0o600); err != nil {
		t.Fatal(err)
	}
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	for _, tc := range []struct {
		data     string
		scripted bool
	}{
		{`{}`, false},
		{`{"dev":{"agent_provider":"scripted","scenario":"s.json"}}`, true},
	} {
		cfg, err := config.Resolve(flags, "test-token", "tls", []byte(tc.data))
		if err != nil {
			t.Fatal(err)
		}
		adapters, err := provideAdapters(cfg, home.Paths{Root: root}, nil, clock.System{}, idgen.UUIDv7{}, logger)
		if err != nil {
			t.Fatal(err)
		}
		if _, ok := adapters[agentrun.ProviderScripted]; ok != tc.scripted {
			t.Fatalf("scripted adapter present = %v, want %v", ok, tc.scripted)
		}
		if tc.scripted {
			runScriptedTurn(t, agentrunimpl.NewManager(cfg, adapters, clock.System{}, idgen.UUIDv7{}, logger))
		}
	}
	if len(devRoutes()) != 1 {
		t.Fatal("dev build lacks the reflection route")
	}
}

func runScriptedTurn(t *testing.T, provider agentrunimpl.Runtime) {
	t.Helper()
	log := &eventLog{ended: make(chan struct{})}
	session, err := provider.Start(t.Context(), &agentrun.Spec{Provider: agentrun.ProviderScripted, Cwd: t.TempDir()}, log)
	if err != nil {
		t.Fatal(err)
	}
	if err := provider.Send(t.Context(), session, &agentrun.Input{Text: "hello"}); err != nil {
		t.Fatal(err)
	}
	select {
	case <-log.ended:
	case <-time.After(5 * time.Second):
		t.Fatal("scripted turn did not end")
	}
	log.mu.Lock()
	defer log.mu.Unlock()
	want := []agentrun.EventType{
		agentrun.EventSessionUpdated, agentrun.EventTurnStarted, agentrun.EventItemStarted, agentrun.EventItemCompleted, agentrun.EventTurnCompleted,
	}
	if len(log.events) != len(want) {
		t.Fatalf("events = %+v", log.events)
	}
	for i, ev := range log.events {
		if ev.Type != want[i] {
			t.Fatalf("event %d = %s, want %s", i, ev.Type, want[i])
		}
		if ev.Item != nil {
			if err := agentrun.ValidateItem(ev.Item); err != nil {
				t.Fatalf("item %d: %v", i, err)
			}
		}
	}
	if err := provider.Close(t.Context(), session); err != nil {
		t.Fatal(err)
	}
}
