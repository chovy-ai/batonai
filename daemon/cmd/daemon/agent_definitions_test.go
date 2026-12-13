package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect"
	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	"github.com/chovy-ai/batonai/shared/errs"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

func TestSkillsForLaunchReadsEnabledDefinitions(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mod, _, _ := newAgentDefinitions(t)
	value, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Fixture"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	enabled, paused := createTestSkill(t, mod.Skills, "enabled"), createTestSkill(t, mod.Skills, "paused")
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{enabled.ID, paused.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkillEnabled(ctx, value.ID, paused.ID, false); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{paused.ID, enabled.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.SetAgentSkills(ctx, value.ID, []string{"missing"}); !errors.Is(err, agentcontract.ErrSkillNotFound) {
		t.Fatalf("replace with missing skill: %v", err)
	}
	files := []agentcontract.SkillFile{{Path: "assets/example.txt", Content: "support"}}
	if _, err := mod.Skills.UpdateSkill(ctx, enabled.ID, agentcontract.SkillUpdate{
		Content: new("current body"), Files: &files,
	}); err != nil {
		t.Fatal(err)
	}
	got, err := mod.Skills.SkillsForLaunch(ctx, value.ID)
	if err != nil || len(got) != 1 || got[0].Name != "enabled" || got[0].Description != "test skill" ||
		got[0].Content != "current body" || !reflect.DeepEqual(got[0].Files, files) {
		t.Fatalf("launch skills = %#v, %v", got, err)
	}
	listed, err := mod.Skills.ListSkills(ctx)
	if err != nil || len(listed) != 2 || !reflect.DeepEqual(listed[1].Agents, []agentcontract.SkillAgent{{ID: value.ID, Name: "Fixture"}}) {
		t.Fatalf("list skill usage including paused links: %#v, %v", listed, err)
	}
	if err := mod.Skills.DeleteSkill(ctx, enabled.ID); err != nil {
		t.Fatal(err)
	}
	got, err = mod.Skills.SkillsForLaunch(ctx, value.ID)
	if err != nil || len(got) != 0 {
		t.Fatalf("launch skills after deletion = %#v, %v", got, err)
	}
	value, err = mod.Definitions.GetAgent(ctx, value.ID)
	if err != nil || !reflect.DeepEqual(value.Skills, []agentcontract.AttachedSkill{{SkillID: paused.ID, Enabled: false}}) {
		t.Fatalf("remaining assignments = %#v, %v", value.Skills, err)
	}
}

func TestAgentAvatarReferenceRollsBack(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mod, files, storage := newAgentDefinitions(t)
	file, err := files.Put(ctx, filestore.PutInput{
		Body: strings.NewReader("avatar bytes"), Name: "avatar.png", MimeType: "image/png", MaxBytes: 100,
	})
	if err != nil {
		t.Fatal(err)
	}
	value, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{
		Name: new("Fixture"), Provider: new("codex"), Avatar: &file.ID,
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := mod.Definitions.UpdateAgent(ctx, value.ID, &agentcontract.Input{Avatar: new("missing")}); !errors.Is(err, filestore.ErrNotFound) {
		t.Fatalf("set missing avatar = %v", err)
	}
	got, err := mod.Definitions.GetAgent(ctx, value.ID)
	if err != nil || got.Config.Avatar != file.ID {
		t.Fatalf("avatar after rollback = %q, %v", got.Config.Avatar, err)
	}
	count := func() int {
		var refs int
		if err := storage.DB(ctx).QueryRowContext(ctx,
			"SELECT count(*) FROM file_ref WHERE owner_kind = 'agent' AND owner_id = ? AND file_id = ?", value.ID, file.ID,
		).Scan(&refs); err != nil {
			t.Fatal(err)
		}
		return refs
	}
	if refs := count(); refs != 1 {
		t.Fatalf("avatar references after rollback = %d", refs)
	}
	got, err = mod.Definitions.UpdateAgent(ctx, value.ID, &agentcontract.Input{Avatar: new("emoji:🧑‍💻")})
	if err != nil || got.Config.Avatar != "emoji:🧑‍💻" || count() != 0 {
		t.Fatalf("replace avatar with emoji: %q, %v", got.Config.Avatar, err)
	}
}

func TestRouterSeededAndConnectRPC(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	mod, _, _ := newAgentDefinitions(t)
	srv := mountConnectRoutes(t, mod.ConnectRoutes)
	client := daemonv1connect.NewAgentServiceClient(srv.Client(), srv.URL)

	listRes, err := client.ListAgents(ctx, connect.NewRequest(&v1.ListAgentsRequest{}))
	if err != nil || listRes.Msg.GetCode() != 0 || len(listRes.Msg.GetData().GetAgents()) != 1 {
		t.Fatalf("ListAgents = %+v, %v", listRes.Msg, err)
	}
	router := listRes.Msg.GetData().GetAgents()[0]
	if router.GetAgentId() != agentcontract.RouterID || router.Provider != nil {
		t.Fatalf("seeded router = %+v, want id=router with nil provider", router)
	}

	// Updating router instructions succeeds.
	updRes, err := client.UpdateAgent(ctx, connect.NewRequest(&v1.UpdateAgentRequest{
		AgentId: agentcontract.RouterID,
		Agent:   &v1.AgentInput{Instructions: new("Custom router prompt.")},
	}))
	if err != nil || updRes.Msg.GetCode() != 0 || updRes.Msg.GetData().GetAgent().GetInstructions() != "Custom router prompt." {
		t.Fatalf("UpdateAgent(router) = %+v, %v", updRes.Msg, err)
	}

	// Editing other router fields or archiving router returns 100002 (ErrInvalidArgument).
	badRes, err := client.UpdateAgent(ctx, connect.NewRequest(&v1.UpdateAgentRequest{
		AgentId: agentcontract.RouterID,
		Agent:   &v1.AgentInput{Provider: new("codex")},
	}))
	if err != nil || badRes.Msg.GetCode() != int32(errs.ErrInvalidArgument.Code()) {
		t.Fatalf("UpdateAgent(router provider) = %+v, %v", badRes.Msg, err)
	}
	archRes, err := client.ArchiveAgent(ctx, connect.NewRequest(&v1.ArchiveAgentRequest{AgentId: agentcontract.RouterID}))
	if err != nil || archRes.Msg.GetCode() != int32(errs.ErrInvalidArgument.Code()) {
		t.Fatalf("ArchiveAgent(router) = %+v, %v", archRes.Msg, err)
	}
}

type capturedTurn struct {
	handle string
	home   string
	launch *agentrun.Launch
}

type agentTestEndpoint struct{}

func (agentTestEndpoint) Addr() netip.AddrPort          { return netip.MustParseAddrPort("127.0.0.1:12345") }
func (agentTestEndpoint) Certificate() (string, string) { return "fixture-fingerprint", "" }

type agentHookHarness struct {
	paths   home.Paths
	conv    *modagentconv.Module
	mod     *modagent.Module
	started chan capturedTurn
	events  chan struct{}

	mu    sync.Mutex
	sinks map[string]agentrun.Sink
}

func newAgentHookHarness(t *testing.T) *agentHookHarness {
	t.Helper()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	clk, ids := clock.System{}, idgen.UUIDv7{}
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	hub := streamimpl.New(clk, logger)
	t.Cleanup(hub.Close)
	jobs := asyncjobqueueimpl.New(logger)
	if err := jobs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := jobs.Stopping(context.Background(), nil); err != nil {
			t.Error(err)
		}
	})
	sched := schedulerimpl.New(clk, logger)
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}

	h := &agentHookHarness{
		paths:   paths,
		started: make(chan capturedTurn, 8),
		events:  make(chan struct{}, 32),
		sinks:   map[string]agentrun.Sink{},
	}
	homesByHandle := map[string]string{}
	var handleSeq int

	runtime := agentruntest.NewMockService(gomock.NewController(t))
	runtime.EXPECT().ValidateLaunch(agentrun.ProviderCodex, gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().SetPermissionMode(gomock.Any(), gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().Close(gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, spec *agentrun.Spec, sink agentrun.Sink) (string, error) {
		h.mu.Lock()
		handleSeq++
		handle := fmt.Sprintf("handle-%d", handleSeq)
		homesByHandle[handle] = spec.Home
		h.sinks[handle] = sink
		h.mu.Unlock()
		return handle, nil
	}).AnyTimes()
	runtime.EXPECT().Send(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, handle string, in *agentrun.Input) error {
		h.mu.Lock()
		homeDir := homesByHandle[handle]
		h.mu.Unlock()
		h.started <- capturedTurn{handle: handle, home: homeDir, launch: in.Launch}
		return nil
	}).AnyTimes()

	h.conv = modagentconv.New(&modagentconv.Deps{
		Store: storage, Clock: clk, IDs: ids, Agents: runtime, Files: files,
		Stream: hub, Jobs: jobs, Scheduler: sched, Credentials: keys,
		Listener: agentTestEndpoint{}, Executable: "/test/daemon", Paths: paths,
		Providers: []convcontract.Provider{convcontract.ProviderCodex}, MaxRunningTurns: 4, Logger: logger,
	})
	h.conv.Sessions.ObserveEvents(func(_ context.Context, _ string, _ []convcontract.Event) {
		select {
		case h.events <- struct{}{}:
		default:
		}
	})
	h.mod = modagent.New(&modagent.Deps{
		Store: storage, Clock: clk, IDs: ids, Files: files, Runtime: runtime,
		Paths: paths, Conversations: h.conv.Sessions, Logger: logger,
	})
	return h
}

func TestAgentHooksWithConversation(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newAgentHookHarness(t)

	// Update router instructions and create a main conversation.
	if _, err := h.mod.Definitions.UpdateAgent(ctx, agentcontract.RouterID, &agentcontract.Input{
		Instructions: new("Router instructions"),
	}); err != nil {
		t.Fatal(err)
	}
	created, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex,
		First:    new(`{"text":"Hello router"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	mainSess, err := h.conv.Sessions.Get(ctx, created.Conversation.ID)
	if err != nil || mainSess.AgentID != agentcontract.RouterID || mainSess.Home != "" {
		t.Fatalf("main session = %+v, %v", mainSess, err)
	}
	mainTurn := waitCapturedTurn(t, h.started)
	if mainTurn.home != "" || mainTurn.launch == nil || mainTurn.launch.Instructions != "Router instructions" {
		t.Fatalf("main turn launch = %+v", mainTurn)
	}

	// Create a preset worker with a skill, custom env/args, and MCP server, then spawn a child under the running main turn.
	worker := createConfiguredWorker(t, h.mod)
	child, err := h.conv.Sessions.CreateChild(ctx, &convcontract.ChildInput{
		ID:              "child-1",
		ParentSessionID: mainSess.ID,
		RootSessionID:   mainSess.ID,
		AgentID:         worker.ID,
		Provider:        convcontract.ProviderCodex,
		Cwd:             mainSess.Cwd,
		Title:           "Review PR",
	})
	if err != nil {
		t.Fatal(err)
	}
	sendRes, err := h.conv.Sessions.Send(ctx, child.SessionID, &convcontract.SendInput{Text: "Check diff"})
	if err != nil || sendRes.TurnID == "" {
		t.Fatalf("send child = %+v, %v", sendRes, err)
	}
	wantHome := filepath.Join(h.paths.Data(), "agents", worker.ID, "home", "codex")
	childTurn := waitCapturedTurn(t, h.started)
	assertChildTurnLaunch(t, &childTurn, wantHome)

	// Complete the child's first turn so its queue becomes idle, then archive the worker.
	h.completeTurn(ctx, t, childTurn.handle)
	h.waitIdle(t, child.SessionID)
	if _, err := h.mod.Definitions.ArchiveAgent(ctx, worker.ID); err != nil {
		t.Fatal(err)
	}

	// Submitting to the archived worker's child holds the item in the queue without starting a turn.
	heldRes, err := h.conv.Sessions.Send(ctx, child.SessionID, &convcontract.SendInput{Text: "Second check"})
	if err != nil || heldRes.TurnID != "" {
		t.Fatalf("send to archived worker = %+v, %v; want held (empty TurnID)", heldRes, err)
	}
	select {
	case unexpected := <-h.started:
		t.Fatalf("archived worker turn started unexpectedly: %+v", unexpected)
	case <-time.After(100 * time.Millisecond):
	}

	// Restoring the worker re-dispatches the held queue after commit.
	if _, err := h.mod.Definitions.RestoreAgent(ctx, worker.ID); err != nil {
		t.Fatal(err)
	}
	resumedTurn := waitCapturedTurn(t, h.started)
	if resumedTurn.launch == nil || resumedTurn.launch.Instructions != "Review code." {
		t.Fatalf("restored worker turn launch = %+v", resumedTurn)
	}

	// Complete open turns cleanly.
	h.completeTurn(ctx, t, resumedTurn.handle)
	h.completeTurn(ctx, t, mainTurn.handle)
}

func createConfiguredWorker(t *testing.T, mod *modagent.Module) agentcontract.Agent {
	t.Helper()
	ctx := t.Context()
	worker, err := mod.Definitions.CreateAgent(ctx, &agentcontract.Input{
		Name:         new("Reviewer"),
		Provider:     new("codex"),
		Instructions: new("Review code."),
		CustomEnv:    &map[string]string{"ROLE": "reviewer"},
		CustomArgs:   &[]string{"--strict"},
		MCPConfig: &agentcontract.MCPConfig{Servers: map[string]agentcontract.MCPServer{
			"zeta":  {Command: "z"},
			"alpha": {URL: "https://example.com/mcp"},
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	sk := createTestSkill(t, mod.Skills, "review-skill")
	if _, err := mod.Definitions.SetAgentSkills(ctx, worker.ID, []string{sk.ID}); err != nil {
		t.Fatal(err)
	}
	return worker
}

func assertChildTurnLaunch(t *testing.T, childTurn *capturedTurn, wantHome string) {
	t.Helper()
	if childTurn.home != wantHome || childTurn.launch == nil || childTurn.launch.Instructions != "Review code." ||
		len(childTurn.launch.Skills) != 1 || childTurn.launch.Skills[0].Name != "review-skill" ||
		childTurn.launch.Env["ROLE"] != "reviewer" || !reflect.DeepEqual(childTurn.launch.Args, []string{"--strict"}) ||
		len(childTurn.launch.MCPServers) != 2 || childTurn.launch.MCPServers[0].Name != "alpha" {
		t.Fatalf("child turn launch = %+v (wantHome=%s)", childTurn, wantHome)
	}
}

func waitCapturedTurn(t *testing.T, ch <-chan capturedTurn) capturedTurn {
	t.Helper()
	select {
	case turn := <-ch:
		return turn
	case <-time.After(5 * time.Second):
		t.Fatal("timed out waiting for Send")
		return capturedTurn{}
	}
}

func (h *agentHookHarness) completeTurn(ctx context.Context, t *testing.T, handle string) {
	t.Helper()
	h.mu.Lock()
	sink := h.sinks[handle]
	h.mu.Unlock()
	if sink == nil {
		t.Fatalf("no mock sink for handle %q", handle)
	}
	if err := sink.OnEvent(ctx, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted}); err != nil {
		t.Fatal(err)
	}
}

func (h *agentHookHarness) waitIdle(t *testing.T, sessionID string) {
	t.Helper()
	timer := time.NewTimer(5 * time.Second)
	defer timer.Stop()
	for {
		s, err := h.conv.Sessions.Get(t.Context(), sessionID)
		if err != nil {
			t.Fatal(err)
		}
		if s.RunningTurnID == "" {
			return
		}
		select {
		case <-h.events:
		case <-timer.C:
			t.Fatalf("session %q stayed busy", sessionID)
		}
	}
}

func newAgentDefinitions(t *testing.T) (*modagent.Module, filestore.Service, *storeimpl.Store) {
	t.Helper()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	clk := clock.System{}
	ids := idgen.UUIDv7{}
	storage, cleanup := storeimpl.New(paths, clk, logger)
	t.Cleanup(cleanup)
	if err := storage.Starting(t.Context()); err != nil {
		t.Fatal(err)
	}
	files := filestoreimpl.New(paths, storage, clk, ids, logger)
	runtime := agentruntest.NewMockService(gomock.NewController(t))
	runtime.EXPECT().ValidateLaunch(agentrun.ProviderCodex, gomock.Any()).Return(nil).AnyTimes()
	mod := modagent.New(&modagent.Deps{
		Store: storage, Clock: clk, IDs: ids, Files: files, Runtime: runtime, Paths: paths, Logger: logger,
	})
	return mod, files, storage
}

func mountConnectRoutes(t *testing.T, routes []route.Connect) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	for _, r := range routes {
		pattern, handler := r()
		mux.Handle(pattern, handler)
	}
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv
}

func createTestSkill(t *testing.T, skills agentcontract.SkillService, name string) agentcontract.Skill {
	t.Helper()
	skill, err := skills.CreateSkill(t.Context(), agentcontract.SkillInput{Name: name, Description: "test skill"})
	if err != nil {
		t.Fatal(err)
	}
	return skill
}
