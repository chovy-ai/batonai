//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/scripted"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const configuredSessionScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"saved-native-ref"},
  "turns":[
    {"match":{"text_contains":"user input\n\nprivate context"},"steps":[{"emit":"turn.completed","status":"completed"}]},
    {"match":{"text_contains":"user input\n\nprivate context"},"steps":[{"emit":"turn.completed","status":"completed"}]}
  ]
}`

type launchScenarioDir string

func (src launchScenarioDir) Scenario() (string, string) { return string(src), "scenario.json" }

type launchRecorder struct {
	*scripted.Adapter
	opens chan agentrun.Spec
}

func (a launchRecorder) Open(ctx context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	a.opens <- spec.Spec
	conn, err := a.Adapter.Open(ctx, spec, emit)
	if err != nil {
		return nil, err
	}
	return conn, nil
}

func TestDevBuildAgentRunLaunchReuseAndResume(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, configuredSessionScenario)
	s, opens, done := newLaunchRecorder(t, f)
	session, err := s.Create(f.ctx, &agentrun.CreateInput{
		Owner: agentrun.Owner{Kind: "test", ID: "launch"}, Provider: agentrun.ProviderScripted,
		Home: t.TempDir(), Instructions: "persisted instructions",
		Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault},
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.SetCwd(f.ctx, session.ID, t.TempDir()); err != nil {
		t.Fatal(err)
	}
	launch := &agentrun.Launch{Instructions: "current instructions", Skills: []agentrun.Skill{
		{Name: "fixture", Content: "version one"},
	}}
	sendConfiguredTurn(t, f, s, session.ID, launch, done)
	first := <-opens
	if first.Home != session.Home || first.NativeRef != "" || first.Instructions != launch.Instructions {
		t.Fatalf("unexpected first open: %+v", first)
	}
	sendConfiguredTurn(t, f, s, session.ID, launch, done)
	select {
	case <-opens:
		t.Fatal("unchanged launch reopened the provider")
	default:
	}
	launch.Skills[0].Content = "version two"
	sendConfiguredTurn(t, f, s, session.ID, launch, done)
	second := <-opens
	if second.NativeRef != "saved-native-ref" || second.Launch.Skills[0].Content != "version two" ||
		first.Launch.Skills[0].Content != "version one" {
		t.Fatalf("unexpected resume with revised skill: %+v", second)
	}
	sendConfiguredTurn(t, f, s, session.ID, nil, done)
	third := <-opens
	if third.NativeRef != second.NativeRef || third.Instructions != "persisted instructions" {
		t.Fatalf("unexpected resume with session instructions: %+v", third)
	}
}

func TestDevBuildAgentRunRejectsBusyAndReservedLaunch(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, configuredSessionScenario)
	session, err := f.sessions.Create(f.ctx, &agentrun.CreateInput{Provider: agentrun.ProviderClaude})
	if err != nil {
		t.Fatal(err)
	}
	reserved := &agentrun.Launch{Args: []string{"--resume=other-session"}}
	if err := f.sessions.ValidateLaunch(agentrun.ProviderClaude, reserved); !errors.Is(err, agentrun.ErrInvalid) {
		t.Fatalf("validate launch error = %v", err)
	}
	if _, err := f.sessions.Send(f.ctx, session.ID, &agentrun.SessionInput{Text: "rejected", Launch: reserved}); !errors.Is(err, agentrun.ErrInvalid) {
		t.Fatalf("invalid send error = %v", err)
	}
	accepted, err := f.sessions.Send(f.ctx, session.ID, &agentrun.SessionInput{Text: "accepted"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.sessions.Send(f.ctx, session.ID, &agentrun.SessionInput{Text: "too soon"}); !errors.Is(err, agentrun.ErrBusy) {
		t.Fatalf("busy send error = %v", err)
	}
	current, err := f.sessions.Get(f.ctx, session.ID)
	if err != nil || current.ActiveTurnID != accepted.Turn.ID || current.LastSeq != accepted.Session.LastSeq {
		t.Fatalf("busy send changed session: %+v, %v", current, err)
	}
	for _, input := range []*agentrun.SessionInput{{Launch: &agentrun.Launch{}}, {Context: "context"}} {
		if _, err := f.sessions.Steer(f.ctx, session.ID, accepted.Turn.ID, input); !errors.Is(err, agentrun.ErrInvalid) {
			t.Fatalf("steer with launch or context error = %v", err)
		}
	}
}

func newLaunchRecorder(t *testing.T, f *conversationFixture) (*agentrunimpl.Sessions, <-chan agentrun.Spec, <-chan struct{}) {
	t.Helper()
	clk, ids, logger := clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler)
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "scenario.json"), []byte(configuredSessionScenario), 0o600); err != nil {
		t.Fatal(err)
	}
	a, err := scripted.New(launchScenarioDir(dir), clk, ids, logger)
	if err != nil {
		t.Fatal(err)
	}
	opens := make(chan agentrun.Spec, 8)
	m := agentrunimpl.NewManager(&config.Config{Agents: config.Agents{MaxRunningTurns: 1}},
		agentrunimpl.Adapters{agentrun.ProviderScripted: launchRecorder{Adapter: a, opens: opens}}, clk, ids, logger)
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(f.ctx), time.Second)
		defer cancel()
		if err := m.Stopping(ctx, nil); err != nil {
			t.Error(err)
		}
	})
	s := agentrunimpl.NewSessions(&config.Config{Agents: config.Agents{MaxRunningTurns: 1}}, f.storage, clk, ids, m, f.jobs, f.files, nil, logger)
	done := make(chan struct{}, 1)
	s.Observe("test", sessionObserverFunc(func(ctx context.Context, _ *agentrun.Session, events []agentrun.SessionEvent) error {
		for i := range events {
			if events[i].Type == string(agentrun.EventTurnCompleted) {
				f.storage.AfterCommit(ctx, func() { done <- struct{}{} })
			}
		}
		return nil
	}))
	return s, opens, done
}

func sendConfiguredTurn(t *testing.T, f *conversationFixture, s *agentrunimpl.Sessions, id string, launch *agentrun.Launch, done <-chan struct{}) {
	t.Helper()
	out, err := s.Send(f.ctx, id, &agentrun.SessionInput{Text: "user input", Context: "private context", Launch: launch})
	if err != nil {
		t.Fatal(err)
	}
	if err := out.Followup(f.ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case <-done:
	case <-f.ctx.Done():
		t.Fatal(f.ctx.Err())
	}
	content, err := s.ReadTurn(f.ctx, id, out.Turn.ID)
	if err != nil || content.Turn.Status != agentrun.TurnCompleted || len(content.Messages) != 1 || content.Messages[0].Text != "user input" {
		t.Fatalf("unexpected persisted turn: %+v, %v", content, err)
	}
	page, err := s.ListEvents(f.ctx, id, out.Events[0].Seq-1, 20)
	if err != nil {
		t.Fatal(err)
	}
	for i := range page.Events {
		event := &page.Events[i]
		if strings.Contains(string(event.Payload), "private context") {
			t.Fatalf("model context leaked into event %s", event.Type)
		}
	}
}
