//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

const managedScenario = `{"version":1,"runtime":{"available":true,"version":"fixture"},"start":{"native_ref":"fixture-ref"},"turns":[
 {"steps":[{"emit":"turn.completed","status":"completed"}]},
 {"match":{"text_contains":"Always answer concisely."},"steps":[{"emit":"turn.completed","status":"completed"}]}
]}`

type launchCapture struct {
	agentrun.Service
	sent agentrun.SessionInput
}

func (c *launchCapture) Submit(ctx context.Context, id string, in *agentrun.SubmitInput) (agentrun.SubmitResult, error) {
	c.sent.ResumesInteractions = append([]string(nil), in.Resumes...)
	return c.Service.Submit(ctx, id, in)
}

func (c *launchCapture) Prepare(kind string, preparer agentrun.TurnPreparer) {
	c.Service.Prepare(kind, &capturePreparation{capture: c, preparer: preparer})
}

type capturePreparation struct {
	capture  *launchCapture
	preparer agentrun.TurnPreparer
}

func (p *capturePreparation) PrepareTurn(ctx context.Context, session *agentrun.Session, request *agentrun.TurnRequest) (agentrun.TurnPreparation, error) {
	result, err := p.preparer.PrepareTurn(ctx, session, request)
	if err == nil {
		p.capture.sent.Launch, p.capture.sent.Context = result.Launch, result.Context
	}
	return result, err
}

func (f *managedFixture) submit(ctx context.Context, input *agentcontract.SessionInput) (agentcontract.SubmitResult, error) {
	raw, err := json.Marshal(struct {
		Text  string                  `json:"text"`
		Files []agentcontract.FileRef `json:"files"`
		Paths []agentcontract.PathRef `json:"paths"`
	}{input.Text, input.Files, input.Paths})
	if err != nil {
		return agentcontract.SubmitResult{}, fmt.Errorf("encode managed input: %w", err)
	}
	return f.mod.Sessions.Submit(ctx, f.key, raw, "")
}

type fixtureEndpoint struct{}

func (fixtureEndpoint) Addr() netip.AddrPort          { return netip.MustParseAddrPort("127.0.0.1:12345") }
func (fixtureEndpoint) Certificate() (string, string) { return "fixture-fingerprint", "" }

type managedFixture struct {
	mod          *modagent.Module
	memories     *modmemory.Module
	paths        home.Paths
	conversation *conversationFixture
	capture      *launchCapture
	key          agentcontract.SessionKey
}

func newManagedFixture(t *testing.T, scenario string) *managedFixture {
	t.Helper()
	return newManagedFixtureWithTurns(t, scenario, 1)
}

func newManagedFixtureWithTurns(t *testing.T, scenario string, maxTurns int) *managedFixture {
	t.Helper()
	f := newConversationFixtureWithTurns(t, scenario, maxTurns)
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	logger, clk, ids := slog.New(slog.DiscardHandler), clock.System{}, idgen.UUIDv7{}
	keys := credentialimpl.New(paths)
	if err := keys.Starting(f.ctx); err != nil {
		t.Fatal(err)
	}
	capture := &launchCapture{Service: f.sessions}
	memories := modmemory.New(&modmemory.Deps{
		Paths: paths, Runtime: capture, Clock: clk, IDs: ids, Logger: logger,
	})
	mod := modagent.New(&modagent.Deps{
		Store: f.storage, Clock: clk, IDs: ids, Files: f.files, Runtime: capture,
		Memory: memories.Sessions, Credentials: keys, Listener: fixtureEndpoint{},
		Paths: paths, Stream: f.hub, Logger: logger, Executable: "/test/daemon",
	})
	model, err := mod.Definitions.CreateAgent(f.ctx, &agentcontract.Input{
		Name: new("Fixture"), Provider: new("scripted"), Instructions: new("First instructions"),
		CustomArgs: &[]string{"--fixture"}, CustomEnv: &map[string]string{"FIXTURE": "enabled"},
	})
	if err != nil {
		t.Fatal(err)
	}
	skill := createTestSkill(t, mod.Skills, "managed-skill")
	if _, err := mod.Definitions.SetAgentSkills(f.ctx, model.ID, []string{skill.ID}); err != nil {
		t.Fatal(err)
	}
	session, err := mod.Sessions.CreateSession(f.ctx, model.ID, t.TempDir())
	if err != nil || session.ActiveTurnID != "" {
		t.Fatalf("lazy managed session: %+v, %v", session, err)
	}
	return &managedFixture{
		mod: mod, memories: memories, paths: paths, conversation: f, capture: capture,
		key: agentcontract.SessionKey{AgentID: model.ID, SessionID: session.ID},
	}
}

func TestDevBuildAgentSessionRetriesReminderAfterRejectedSend(t *testing.T) {
	t.Parallel()
	f := newManagedFixture(t, managedScenario)
	ctx := f.conversation.ctx
	client := f.conversation.subscribeTopics(t, []string{agentcontract.TopicAgentSessions})
	if _, err := f.submit(ctx, &agentcontract.SessionInput{Text: "First message"}); err != nil {
		t.Fatal(err)
	}
	launch := f.capture.sent.Launch
	if !strings.Contains(launch.Instructions, "First instructions") || !strings.Contains(launch.Instructions, "## Memory") ||
		len(launch.Args) != 1 || launch.Env["FIXTURE"] != "enabled" ||
		len(launch.AllowedTools) != 1 || launch.AllowedTools[0] != memorycontract.MCPAllowed ||
		!launch.DisableNativeMemory || len(launch.WritableDirs) < 2 ||
		len(launch.Skills) != 1 || launch.Skills[0].Name != "managed-skill" {
		t.Fatalf("first send did not capture the agent definition, memory dirs, and skills: %+v", launch)
	}
	f.waitIdle(t, client)
	tool := launch.MCPServers[len(launch.MCPServers)-1]
	memSessionID := tool.Env[memorycontract.SessionEnvVar]
	if memSessionID == "" || tool.Env["BATONAI_TOKEN"] != "" {
		t.Fatalf("unexpected batonai_memory MCP env: %+v", tool.Env)
	}
	// Write a note directly to the mounted agent memory directory (simulating agent Write tool).
	writeAgentNote(t, f.paths, f.key.AgentID, "notes/concise.md", "Always answer concisely.\n")
	if _, err := f.memories.Tools.Mark(ctx, memSessionID, memorycontract.OwnerAgent, "Possible preference"); err != nil {
		t.Fatalf("Mark: %v", err)
	}

	before := launch.Instructions
	rejected := &agentcontract.SessionInput{Text: "invalid file", Files: []agentcontract.FileRef{{ID: "missing"}}}
	if _, err := f.submit(ctx, rejected); err == nil {
		t.Fatal("send with a missing attachment succeeded")
	}
	if _, err := f.submit(ctx, &agentcontract.SessionInput{Text: "Retry"}); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(f.capture.sent.Context, "Always answer concisely.") || f.capture.sent.Launch.Instructions != before {
		t.Fatalf("failed submission advanced memory or changed frozen instructions; context=%q", f.capture.sent.Context)
	}
	f.waitIdle(t, client)
}

func (f *managedFixture) waitIdle(t *testing.T, client stream.Client) {
	t.Helper()
	f.waitSession(t, client, func(s *agentcontract.Session) bool { return s.ActiveTurnID == "" })
}

func (f *managedFixture) waitSession(t *testing.T, client stream.Client, ready func(*agentcontract.Session) bool) {
	t.Helper()
	ctx := f.conversation.ctx
	for {
		s, err := f.mod.Sessions.GetSession(ctx, f.key)
		if err != nil {
			t.Fatal(err)
		}
		if ready(&s) {
			return
		}
		select {
		case <-client.Deliveries():
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		}
	}
}

func writeAgentNote(t *testing.T, paths home.Paths, agentID, relPath, content string) {
	t.Helper()
	target := filepath.Join(paths.Data(), "agents", agentID, "memory", relPath)
	if err := os.MkdirAll(filepath.Dir(target), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(target, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestDevBuildAgentSessionOwnershipAndDeletion(t *testing.T) {
	t.Parallel()
	f := newManagedFixture(t, managedScenario)
	ctx := f.conversation.ctx
	other, err := f.mod.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Other"), Provider: new("scripted")})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.mod.Sessions.GetSession(ctx, agentcontract.SessionKey{AgentID: other.ID, SessionID: f.key.SessionID}); !errors.Is(err, agentcontract.ErrSessionNotFound) {
		t.Fatalf("cross-agent session read: %v", err)
	}
	client := f.conversation.subscribeTopics(t, []string{agentcontract.TopicAgentSessions})
	if _, err := f.submit(ctx, &agentcontract.SessionInput{Text: "First"}); err != nil {
		t.Fatal(err)
	}
	f.waitIdle(t, client)
	tool := f.capture.sent.Launch.MCPServers[0]
	memSessionID := tool.Env[memorycontract.SessionEnvVar]
	writeAgentNote(t, f.paths, f.key.AgentID, "notes/keep.md", "Keep this note.\n")
	if _, err := f.memories.Tools.Mark(ctx, memSessionID, memorycontract.OwnerAgent, "Check later"); err != nil {
		t.Fatalf("Mark before delete: %v", err)
	}
	if err := f.mod.Sessions.DeleteSession(ctx, f.key); err != nil {
		t.Fatal(err)
	}
	if _, err := f.memories.Tools.Mark(ctx, memSessionID, memorycontract.OwnerAgent, "After delete"); !errors.Is(err, memorycontract.ErrSessionNotAttached) {
		t.Fatalf("deleted session mark error = %v, want ErrSessionNotAttached", err)
	}
	var rows int
	if err := f.conversation.storage.DB(ctx).QueryRowContext(ctx, "SELECT count(*) FROM session WHERE owner_kind = 'agent'").Scan(&rows); err != nil || rows != 0 {
		t.Fatalf("runtime session rows after deletion: %d, %v", rows, err)
	}
	if _, err := f.memories.Browse.ReadFile(ctx, memorycontract.StoreRef{OwnerKind: memorycontract.OwnerAgent, OwnerID: f.key.AgentID}, "notes/keep.md"); err != nil {
		t.Fatalf("deleting a session removed the agent's memory: %v", err)
	}
}

const managedRecoveryScenario = `{"version":1,"runtime":{"available":true},"start":{"native_ref":"fixture-ref"},"turns":[
 {"steps":[
  {"emit":"turn.started","turn_ref":"first"},
  {"emit":"interaction.requested","interaction":{"id":"approve","kind":"approval","payload":{"tool":"fixture","input":{}}}},
  {"await_respond":"approve","declined":[]},
  {"emit":"turn.completed","status":"completed"}
 ]}
]}`

func TestDevBuildAgentSessionRecoversDetachedInteraction(t *testing.T) {
	t.Parallel()
	f := newManagedFixture(t, managedRecoveryScenario)
	ctx := f.conversation.ctx
	client := f.conversation.subscribeTopics(t, []string{agentcontract.TopicAgentSessions})
	first, err := f.submit(ctx, &agentcontract.SessionInput{Text: "First"})
	if err != nil {
		t.Fatal(err)
	}
	if queued, err := f.submit(ctx, &agentcontract.SessionInput{Text: "Busy"}); err != nil || queued.Turn != nil || queued.Submission.Status != agentrun.SubmissionQueued {
		t.Fatalf("submit while running = %+v %v", queued, err)
	}
	f.waitSession(t, client, func(s *agentcontract.Session) bool { return s.PendingInteractions == 1 })
	assertRecoverAndResume(t, f, first.Turn.ID)
}

func assertRecoverAndResume(t *testing.T, f *managedFixture, firstID string) {
	t.Helper()
	ctx := f.conversation.ctx
	writeAgentNote(t, f.paths, f.key.AgentID, "notes/after-restart.md", "Remember after restart.\n")
	starter, ok := f.mod.Unit.Service.(lifecycle.Starter)
	if !ok {
		t.Fatalf("agent module unit does not implement lifecycle.Starter")
	}
	if err := starter.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	page, err := f.mod.Sessions.ListTurns(ctx, f.key, 0, 10)
	if err != nil || len(page.Turns) != 1 {
		t.Fatalf("recovered turns: %d, %v", len(page.Turns), err)
	}
	turn := &page.Turns[0]
	if turn.Turn.ID != firstID || turn.Turn.Status == agentrun.TurnRunning || len(turn.Interactions) != 1 || !turn.Interactions[0].Detached {
		t.Fatalf("turn did not recover with a detached interaction: %+v", turn)
	}
	if _, err := f.mod.Definitions.UpdateAgent(ctx, f.key.AgentID, &agentcontract.Input{Provider: new("codex"), Instructions: new("Revised instructions")}); err != nil {
		t.Fatal(err)
	}
	if err := f.mod.Sessions.AnswerInteraction(ctx, f.key, turn.Interactions[0].ID, "declined", `{}`); err != nil {
		t.Fatal(err)
	}
	input := &f.capture.sent
	if len(input.ResumesInteractions) != 1 || input.ResumesInteractions[0] != turn.Interactions[0].ID ||
		input.Launch == nil || len(input.Launch.Args) != 0 ||
		!strings.Contains(input.Launch.Instructions, "Revised instructions") || !strings.Contains(input.Context, "Remember after restart.") {
		t.Fatalf("detached send lacked the remembered context or used the wrong provider's launch configuration; context=%q", input.Context)
	}
}

func TestDevBuildMemoryBrowseMatchesAgentView(t *testing.T) {
	t.Parallel()
	f := newManagedFixture(t, managedScenario)
	ctx := f.conversation.ctx
	writeAgentNote(t, f.paths, f.key.AgentID, "MEMORY.md", "# Agent Notes\nUse short commits.\n")
	srv := mountConnectRoutes(t, f.memories.ConnectRoutes)
	client := daemonv1connect.NewMemoryServiceClient(srv.Client(), srv.URL)

	storesRes, err := client.ListMemoryStores(ctx, connect.NewRequest(&v1.ListMemoryStoresRequest{}))
	if err != nil || storesRes.Msg.GetCode() != 0 || len(storesRes.Msg.GetData().GetStores()) == 0 {
		t.Fatalf("ListMemoryStores = %v, %v", storesRes, err)
	}
	fileRes, err := client.ReadMemoryFile(ctx, connect.NewRequest(&v1.ReadMemoryFileRequest{
		OwnerKind: string(memorycontract.OwnerAgent),
		OwnerId:   f.key.AgentID,
		Path:      "MEMORY.md",
	}))
	if err != nil || fileRes.Msg.GetCode() != 0 || !strings.Contains(fileRes.Msg.GetData().GetFile().GetContent(), "Use short commits.") {
		t.Fatalf("ReadMemoryFile = %v, %v", fileRes, err)
	}
	if _, err := f.submit(ctx, &agentcontract.SessionInput{Text: "First"}); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(f.capture.sent.Launch.Instructions, "Use short commits.") {
		t.Fatalf("agent memory instructions did not include MEMORY.md: %q", f.capture.sent.Launch.Instructions)
	}
}
