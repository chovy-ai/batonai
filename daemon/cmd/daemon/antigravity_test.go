//go:build legacy

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/antigravity"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

type fallbackForkAdapter struct {
	mu           sync.Mutex
	nextID       int
	openedSpecs  []adapterkit.OpenSpec
	nativeForked bool
}

func (a *fallbackForkAdapter) Probe(context.Context) (agentrun.Runtime, error) {
	return agentrun.Runtime{Available: true, Version: "1.5.17"}, nil
}

func (a *fallbackForkAdapter) Models(context.Context) ([]agentrun.Model, error) {
	return []agentrun.Model{{ID: "gemini-3.1-pro", Name: "Gemini 3.1 Pro", Default: true}}, nil
}

func (a *fallbackForkAdapter) Open(_ context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	a.mu.Lock()
	if spec.Fork != nil {
		a.nativeForked = true
		a.mu.Unlock()
		return nil, adapterkit.ErrNativeForkUnsupported
	}
	a.nextID++
	ref := fmt.Sprintf(`{"session":"acp-%d"}`, a.nextID)
	a.openedSpecs = append(a.openedSpecs, *spec)
	a.mu.Unlock()
	emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: ref})
	return &fallbackForkConn{emit: emit}, nil
}

type fallbackForkConn struct {
	emit adapterkit.Emit
}

func (c *fallbackForkConn) Send(_ context.Context, in *agentrun.Input) error {
	reply := "reply to " + in.Text
	c.emit(&agentrun.Event{Type: agentrun.EventTurnStarted, TurnRef: "turn-" + in.Text, TurnStatus: agentrun.TurnRunning})
	c.emit(&agentrun.Event{
		Type: agentrun.EventItemStarted,
		Item: &agentrun.Item{ID: "item-" + in.Text, Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress},
	})
	c.emit(&agentrun.Event{
		Type: agentrun.EventItemCompleted,
		Item: &agentrun.Item{ID: "item-" + in.Text, Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: &reply},
	})
	c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnRef: "turn-" + in.Text, TurnStatus: agentrun.TurnCompleted})
	return nil
}

func (*fallbackForkConn) Steer(context.Context, *agentrun.Input) error { return agentrun.ErrInvalid }

func (*fallbackForkConn) Respond(context.Context, string, agentrun.Response) error { return nil }

func (*fallbackForkConn) SetPermissionMode(context.Context, agentrun.PermissionMode) error {
	return nil
}
func (*fallbackForkConn) Interrupt(context.Context) error                 { return nil }
func (*fallbackForkConn) Terminate(context.Context, process.Signal) error { return nil }
func (*fallbackForkConn) OwnsProcess() bool                               { return false }
func (*fallbackForkConn) Close(context.Context) error                     { return nil }

type forkDoneObserver struct {
	sessionID string
	done      chan struct{}
}

func (o *forkDoneObserver) OnEvents(_ context.Context, sess *agentrun.Session, events []agentrun.SessionEvent) error {
	if sess.ID != o.sessionID {
		return nil
	}
	for i := range events {
		if events[i].Type == string(agentrun.EventTurnCompleted) {
			select {
			case o.done <- struct{}{}:
			default:
			}
		}
	}
	return nil
}

func TestAntigravityForkFallbackPreservesHomeAndReferenceHistory(t *testing.T) {
	t.Parallel()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	clk, ids, logger := clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler)
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(ctx); err != nil {
		t.Fatalf("start store: %v", err)
	}

	fake := &fallbackForkAdapter{}
	cfg, err := config.Resolve(config.Flags{}, "test-token", "tls", nil)
	if err != nil {
		t.Fatalf("resolve config: %v", err)
	}
	mgr := agentrunimpl.NewManager(cfg, agentrunimpl.Adapters{agentrun.ProviderAntigravity: fake}, clk, ids, logger)
	jobs := asyncjobqueueimpl.New(logger)
	if err := jobs.Starting(ctx); err != nil {
		t.Fatalf("start jobs: %v", err)
	}
	t.Cleanup(func() {
		if stopErr := jobs.Stopping(context.WithoutCancel(ctx), nil); stopErr != nil {
			t.Errorf("stop jobs: %v", stopErr)
		}
	})
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	sessions := agentrunimpl.NewSessions(cfg, storage, clk, ids, mgr, jobs, files, nil, logger)

	cwd := t.TempDir()
	agentHome := t.TempDir()
	var created agentrun.Session
	if err := storage.InTx(ctx, func(ctx context.Context) error {
		var createErr error
		created, createErr = sessions.Create(ctx, &agentrun.CreateInput{
			Owner:        agentrun.Owner{Kind: "conversation", ID: "conv-source"},
			Provider:     agentrun.ProviderAntigravity,
			Cwd:          cwd,
			Home:         agentHome,
			Instructions: "Base agent rule.",
		})
		return createErr
	}); err != nil {
		t.Fatalf("Create: %v", err)
	}

	obs := &forkDoneObserver{sessionID: created.ID, done: make(chan struct{}, 1)}
	sessions.Observe("conversation", obs)

	var sendRes agentrun.SendResult
	if err := storage.InTx(ctx, func(ctx context.Context) error {
		var sendErr error
		sendRes, sendErr = sessions.Send(ctx, created.ID, &agentrun.SessionInput{
			Text: "remember banana",
		})
		return sendErr
	}); err != nil {
		t.Fatalf("Send: %v", err)
	}
	if sendRes.Followup != nil {
		if err := sendRes.Followup(ctx); err != nil {
			t.Fatalf("Send followup: %v", err)
		}
	}
	select {
	case <-obs.done:
	case <-ctx.Done():
		t.Fatal("timed out waiting for source turn")
	}

	var forked agentrun.ForkResult
	err = sessions.Fork(ctx, &agentrun.ForkInput{
		SourceID:      created.ID,
		ThroughTurnID: sendRes.Turn.ID,
		Owner:         agentrun.Owner{Kind: "conversation", ID: "conv-fork"},
	}, func(_ context.Context, res *agentrun.ForkResult) error {
		forked = *res
		return nil
	})
	if err != nil {
		t.Fatalf("Fork fallback failed: %v", err)
	}
	assertAntigravityForkResult(t, fake, created.ID, agentHome, &forked)
}

func assertAntigravityForkResult(t *testing.T, fake *fallbackForkAdapter, sourceID, agentHome string, forked *agentrun.ForkResult) {
	t.Helper()
	if forked.Session.ID == "" || forked.Session.ID == sourceID {
		t.Fatalf("expected new forked session, got %+v", forked.Session)
	}
	if forked.Session.Home != agentHome {
		t.Fatalf("forked Home = %q, want %q", forked.Session.Home, agentHome)
	}
	if !strings.Contains(forked.Session.Instructions, "Base agent rule.") || !strings.Contains(forked.Session.Instructions, "remember banana") {
		t.Fatalf("expected fallback instructions with base rule and reference history, got: %q", forked.Session.Instructions)
	}
	fake.mu.Lock()
	defer fake.mu.Unlock()
	if !fake.nativeForked {
		t.Fatal("expected native fork to be attempted before fallback")
	}
	if len(fake.openedSpecs) < 2 {
		t.Fatalf("expected at least 2 open specs (source + fallback), got %d", len(fake.openedSpecs))
	}
	lastSpec := fake.openedSpecs[len(fake.openedSpecs)-1]
	if lastSpec.Home != agentHome || !strings.Contains(lastSpec.Instructions, "remember banana") {
		t.Fatalf("unexpected fallback open spec: %+v", lastSpec)
	}
}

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
