package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/antigravity"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

func TestLiveAntigravityACP(t *testing.T) {
	t.Parallel()
	if os.Getenv("BATONAI_LIVE_ANTIGRAVITY") != "1" {
		t.Skip("set BATONAI_LIVE_ANTIGRAVITY=1 to run live agy acp smoke test")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 90*time.Second)
	defer cancel()

	a := newLiveAntigravityAdapter(ctx, t)
	rt, err := a.Probe(ctx)
	if err != nil || !rt.Available {
		t.Fatalf("Probe: %+v err=%v", rt, err)
	}
	t.Logf("Probe: %+v", rt)

	models, err := a.Models(ctx)
	if err != nil || len(models) == 0 {
		t.Fatalf("Models: count=%d err=%v", len(models), err)
	}
	t.Logf("Models: count=%d first=%+v", len(models), models[0])

	cwd := t.TempDir()
	nativeRef := runLiveAntigravityTurn(ctx, t, a, cwd)
	assertLiveAntigravityResumeAndHome(ctx, t, a, cwd, nativeRef)
}

func newLiveAntigravityAdapter(ctx context.Context, t *testing.T) *antigravity.Adapter {
	t.Helper()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Run(), 0o700); err != nil {
		t.Fatalf("mkdir run: %v", err)
	}
	logger := slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{Level: slog.LevelWarn}))
	runner := processimpl.New(paths, idgen.UUIDv7{}, trace.New(), logger)
	if err := runner.Starting(ctx); err != nil {
		t.Fatalf("start process manager: %v", err)
	}
	safego.Go(func() {
		if runErr := runner.Running(ctx); runErr != nil {
			logger.Debug("live test process runner stopped", "error", runErr)
		}
	}, func(any) {})
	t.Cleanup(func() {
		stopCtx, stopCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer stopCancel()
		if stopErr := runner.Stopping(stopCtx, nil); stopErr != nil {
			t.Errorf("stop process manager: %v", stopErr)
		}
	})
	a := antigravity.New(runner, clock.System{}, idgen.UUIDv7{}, config.AgentCLI{}, logger)
	t.Cleanup(func() {
		stopCtx, stopCancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer stopCancel()
		if stopErr := a.Stop(stopCtx); stopErr != nil {
			t.Errorf("stop adapter: %v", stopErr)
		}
	})
	return a
}

func runLiveAntigravityTurn(ctx context.Context, t *testing.T, a *antigravity.Adapter, cwd string) string {
	t.Helper()
	var (
		mu            sync.Mutex
		nativeRef     string
		assistantText strings.Builder
		turnDone      = make(chan *agentrun.Event, 1)
	)
	conn, err := a.Open(ctx, &adapterkit.OpenSpec{
		Session:        "live-smoke-1",
		Provider:       agentrun.ProviderAntigravity,
		Cwd:            cwd,
		PermissionMode: agentrun.PermissionModeDefault,
		Instructions:   "Always reply in a single word.",
	}, func(ev *agentrun.Event) {
		mu.Lock()
		defer mu.Unlock()
		switch ev.Type {
		case agentrun.EventSessionUpdated:
			nativeRef = ev.NativeRef
		case agentrun.EventItemCompleted:
			if ev.Item != nil && ev.Item.Kind == agentrun.ItemAssistantText && ev.Item.Text != nil {
				assistantText.WriteString(*ev.Item.Text)
			}
		case agentrun.EventTurnCompleted:
			select {
			case turnDone <- ev:
			default:
			}
		case agentrun.EventTurnStarted, agentrun.EventItemStarted, agentrun.EventItemUpdated,
			agentrun.EventItemDelta, agentrun.EventInteractionRequested, agentrun.EventInteractionResolved,
			agentrun.EventSessionFailed, agentrun.EventBackgroundTask:
		}
	})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	var parsedRef map[string]string
	if err := json.Unmarshal([]byte(nativeRef), &parsedRef); err != nil || parsedRef["session"] == "" {
		t.Fatalf("unexpected nativeRef %q: %v", nativeRef, err)
	}
	if err := conn.Send(ctx, &agentrun.Input{Text: "Reply with just OK"}); err != nil {
		t.Fatalf("Send: %v", err)
	}
	select {
	case done := <-turnDone:
		if done.TurnStatus != agentrun.TurnCompleted {
			t.Fatalf("TurnStatus = %s failure=%v", done.TurnStatus, done.Failure)
		}
		mu.Lock()
		reply := assistantText.String()
		mu.Unlock()
		t.Logf("Turn completed: reply=%q usage=%+v", reply, done.Usage)
	case <-ctx.Done():
		t.Fatal("timed out waiting for live turn")
	}
	if err := conn.Close(ctx); err != nil {
		t.Fatalf("Close: %v", err)
	}
	return nativeRef
}

func assertLiveAntigravityResumeAndHome(ctx context.Context, t *testing.T, a *antigravity.Adapter, cwd, nativeRef string) {
	t.Helper()
	resumedConn, err := a.Open(ctx, &adapterkit.OpenSpec{
		Session:        "live-smoke-1",
		Provider:       agentrun.ProviderAntigravity,
		Cwd:            cwd,
		NativeRef:      nativeRef,
		PermissionMode: agentrun.PermissionModeDefault,
	}, func(*agentrun.Event) {})
	if err != nil {
		t.Fatalf("Resume Open: %v", err)
	}
	if err := resumedConn.Close(ctx); err != nil {
		t.Fatalf("close resumed conn: %v", err)
	}

	agentHome := t.TempDir()
	var homeRef string
	ownedConn, err := a.Open(ctx, &adapterkit.OpenSpec{
		Session:        "live-smoke-agent",
		Provider:       agentrun.ProviderAntigravity,
		Cwd:            cwd,
		Home:           agentHome,
		PermissionMode: agentrun.PermissionModeDefault,
	}, func(ev *agentrun.Event) {
		if ev.Type == agentrun.EventSessionUpdated {
			homeRef = ev.NativeRef
		}
	})
	if err != nil {
		t.Fatalf("Managed Home Open: %v", err)
	}
	if !ownedConn.OwnsProcess() || homeRef == "" {
		t.Fatalf("expected owned process and non-empty ref, got owns=%v ref=%q", ownedConn.OwnsProcess(), homeRef)
	}
	if err := ownedConn.Close(ctx); err != nil {
		t.Fatalf("close owned conn: %v", err)
	}
}
