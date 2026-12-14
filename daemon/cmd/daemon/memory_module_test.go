package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect"
	"go.uber.org/mock/gomock"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentruntest"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore/filestoreimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler/schedulerimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream/streamimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	modmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

type capturedMemorySend struct {
	handle string
	text   string
	launch *agentrun.Launch
}

type memoryIntegrationHarness struct {
	paths     home.Paths
	conv      *modagentconv.Module
	agents    *modagent.Module
	memories  *modmemory.Module
	keys      *credentialimpl.Service
	uiClient  daemonv1connect.AgentMemoryServiceClient
	toolCli   daemonv1connect.MemoryToolServiceClient
	sends     chan capturedMemorySend
	events    chan struct{}
	mu        sync.Mutex
	sinks     map[string]agentrun.Sink
	handleSeq int
}

func newMemoryIntegrationHarness(t *testing.T) *memoryIntegrationHarness {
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
		stopCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := jobs.Stopping(stopCtx, nil); err != nil {
			t.Error(err)
		}
	})
	sched := schedulerimpl.New(clk, logger)
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	memStore := agentmemoryimpl.New(paths, clk, logger)

	h := &memoryIntegrationHarness{
		paths:  paths,
		keys:   keys,
		sends:  make(chan capturedMemorySend, 16),
		events: make(chan struct{}, 64),
		sinks:  map[string]agentrun.Sink{},
	}

	runtime := agentruntest.NewMockService(gomock.NewController(t))
	runtime.EXPECT().ValidateLaunch(agentrun.ProviderCodex, gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().SetPermissionMode(gomock.Any(), gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().GenerateTitle(gomock.Any(), gomock.Any(), gomock.Any(), gomock.Any()).Return("", nil).AnyTimes()
	runtime.EXPECT().Close(gomock.Any(), gomock.Any()).Return(nil).AnyTimes()
	runtime.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, _ *agentrun.Spec, sink agentrun.Sink) (string, error) {
		h.mu.Lock()
		h.handleSeq++
		handle := fmt.Sprintf("mem-handle-%d", h.handleSeq)
		h.sinks[handle] = sink
		h.mu.Unlock()
		return handle, nil
	}).AnyTimes()
	runtime.EXPECT().Send(gomock.Any(), gomock.Any(), gomock.Any()).DoAndReturn(func(_ context.Context, handle string, in *agentrun.Input) error {
		h.sends <- capturedMemorySend{handle: handle, text: in.Text, launch: in.Launch}
		return nil
	}).AnyTimes()

	h.conv = modagentconv.New(&modagentconv.Deps{
		Store: storage, Clock: clk, IDs: ids, Agents: runtime, Files: files,
		Stream: hub, Jobs: jobs, Scheduler: sched, Credentials: keys,
		Listener: agentTestEndpoint{}, Executable: "/test/daemon", Paths: paths,
		Providers: []convcontract.Provider{convcontract.ProviderCodex}, MaxRunningTurns: 8, Logger: logger,
	})
	h.conv.Sessions.ObserveEvents(func(_ context.Context, _ string, _ []convcontract.Event) {
		select {
		case h.events <- struct{}{}:
		default:
		}
	})
	h.agents = modagent.New(&modagent.Deps{
		Store: storage, Clock: clk, IDs: ids, Files: files, Runtime: runtime,
		Paths: paths, Conversations: h.conv.Sessions, Logger: logger,
	})
	h.memories = modmemory.New(&modmemory.Deps{
		Store: storage, Memory: memStore, Agents: h.agents.Definitions,
		Conversations: h.conv.Sessions, Logger: logger,
	})
	routes := make([]route.Connect, 0, len(h.memories.ConnectRoutes)+len(h.memories.ToolRoutes))
	routes = append(routes, h.memories.ConnectRoutes...)
	routes = append(routes, h.memories.ToolRoutes...)
	srv := mountConnectRoutes(t, routes)
	h.uiClient = daemonv1connect.NewAgentMemoryServiceClient(srv.Client(), srv.URL)
	h.toolCli = daemonv1connect.NewMemoryToolServiceClient(srv.Client(), srv.URL)
	return h
}

func (h *memoryIntegrationHarness) waitSend(t *testing.T) capturedMemorySend {
	t.Helper()
	select {
	case s := <-h.sends:
		return s
	case <-time.After(5 * time.Second):
		t.Fatal("timed out waiting for provider Send")
		return capturedMemorySend{}
	}
}

func (h *memoryIntegrationHarness) emitSessionUpdatedAndComplete(ctx context.Context, t *testing.T, handle, nativeRef string) {
	t.Helper()
	h.mu.Lock()
	sink := h.sinks[handle]
	h.mu.Unlock()
	if sink == nil {
		t.Fatalf("missing sink for handle %q", handle)
	}
	if nativeRef != "" {
		if err := sink.OnEvent(ctx, &agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: nativeRef}); err != nil {
			t.Fatal(err)
		}
	}
	if err := sink.OnEvent(ctx, &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted}); err != nil {
		t.Fatal(err)
	}
}

func (h *memoryIntegrationHarness) waitIdle(t *testing.T, sessionID string) {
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

func TestMemoryDocumentEditValidationAndTrash(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newMemoryIntegrationHarness(t)
	worker, err := h.agents.Definitions.CreateAgent(ctx, &agentcontract.Input{Name: new("Memory fixture"), Provider: new("codex")})
	if err != nil {
		t.Fatal(err)
	}
	const path = "reference/guide.md"
	if _, err := h.memories.Memory.WriteMemory(ctx, memorycontract.MemoryAccess{AgentID: worker.ID}, &memorycontract.MemoryWrite{
		Path: path, Title: "Guide", Description: "Summary", Body: "Original body.",
	}); err != nil {
		t.Fatal(err)
	}

	before := readMemoryRPC(t, h.uiClient, worker.ID, path)
	edited := "---\ntitle: Updated Guide\ndescription: New summary\nsource: fake\n---\nRevised body."
	req := &v1.WriteMemoryDocumentRequest{
		AgentId: worker.ID, Path: path, Document: edited, ExpectedUpdatedAt: before.GetUpdatedAt(),
	}
	updated := writeMemoryDocumentRPC(t, h.uiClient, req, 0)
	if updated.GetTitle() != "Updated Guide" || strings.Contains(updated.GetDocument(), "fake") ||
		!proto.Equal(updated, readMemoryRPC(t, h.uiClient, worker.ID, path)) {
		t.Fatalf("unexpected updated entry: %v", updated)
	}

	// Stale expected_updated_at fails with 216008; omitting it overwrites.
	writeMemoryDocumentRPC(t, h.uiClient, req, int32(memorycontract.ErrMemoryConflict.Code()))
	req.ExpectedUpdatedAt = nil
	overwritten := writeMemoryDocumentRPC(t, h.uiClient, req, 0)

	// Missing entry fails with 216002; oversized body fails with 216009; malformed fails with 216010.
	writeMemoryDocumentRPC(t, h.uiClient, &v1.WriteMemoryDocumentRequest{
		AgentId: worker.ID, Path: "reference/absent.md", Document: "---\ntitle: T\ndescription: D\n---\nBody",
	}, int32(memorycontract.ErrMemoryNotFound.Code()))
	writeMemoryDocumentRPC(t, h.uiClient, &v1.WriteMemoryDocumentRequest{
		AgentId: worker.ID, Path: path, Document: "---\ntitle: T\ndescription: D\n---\n" + strings.Repeat("x", 8193),
	}, int32(memorycontract.ErrMemoryTooLarge.Code()))
	writeMemoryDocumentRPC(t, h.uiClient, &v1.WriteMemoryDocumentRequest{
		AgentId: worker.ID, Path: path, Document: "No frontmatter",
	}, int32(memorycontract.ErrInvalidMemory.Code()))

	// Delete moves to trash; ReadTrash returns the canonical entry; Restore brings it back.
	delRes, err := h.uiClient.DeleteMemory(ctx, connect.NewRequest(&v1.DeleteMemoryRequest{AgentId: worker.ID, Path: path}))
	if err != nil || delRes.Msg.GetCode() != 0 {
		t.Fatalf("DeleteMemory = %v, %v", delRes, err)
	}
	trashRes, err := h.uiClient.ListTrash(ctx, connect.NewRequest(&v1.ListTrashRequest{AgentId: worker.ID}))
	if err != nil || trashRes.Msg.GetCode() != 0 || len(trashRes.Msg.GetData().GetEntries()) != 1 {
		t.Fatalf("ListTrash = %v, %v", trashRes, err)
	}
	trashPath := trashRes.Msg.GetData().GetEntries()[0].GetTrashPath()
	readTrash, err := h.uiClient.ReadTrash(ctx, connect.NewRequest(&v1.ReadTrashRequest{AgentId: worker.ID, TrashPath: trashPath}))
	if err != nil || readTrash.Msg.GetCode() != 0 || !proto.Equal(readTrash.Msg.GetData().GetEntry(), overwritten) {
		t.Fatalf("ReadTrash = %v, %v", readTrash, err)
	}
	restoreRes, err := h.uiClient.RestoreMemory(ctx, connect.NewRequest(&v1.RestoreMemoryRequest{AgentId: worker.ID, TrashPath: trashPath}))
	if err != nil || restoreRes.Msg.GetCode() != 0 {
		t.Fatalf("RestoreMemory = %v, %v", restoreRes, err)
	}

	// Archiving the agent rejects memory writes with 206002 while reads remain allowed.
	if _, err := h.agents.Definitions.ArchiveAgent(ctx, worker.ID); err != nil {
		t.Fatal(err)
	}
	writeMemoryDocumentRPC(t, h.uiClient, req, int32(agentcontract.ErrAgentArchived.Code()))
	_ = readMemoryRPC(t, h.uiClient, worker.ID, path)
}

func TestMemoryWithConversationRemindersCompactionAndDeletion(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	h := newMemoryIntegrationHarness(t)

	// Main session 1 starts and receives batonai_memory tool with unified session token.
	conv1, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex,
		First:    new(`{"text":"Remember our deploy rule"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	send1 := h.waitSend(t)
	memServer := findMCPServer(t, send1.launch, "batonai_memory")
	session1ID := memServer.Env[convcontract.ToolEnvSession]
	token1 := memServer.Env[convcontract.ToolEnvToken]
	if session1ID != conv1.Conversation.ID || token1 == "" || !strings.Contains(send1.launch.Instructions, "## Memory") {
		t.Fatalf("unexpected memory launch: env=%v", memServer.Env)
	}

	// Session 1 writes router memory via MemoryToolService.
	wRes, err := h.toolCli.Write(ctx, connect.NewRequest(&v1.WriteRequest{
		SessionId: session1ID, Token: token1,
		Entry: &v1.MemoryToolWrite{
			Path: "feedback/deploy", Title: "Deploy rule", Description: "Always tag releases", Body: "Use semver tags.",
		},
	}))
	if err != nil || wRes.Msg.GetCode() != 0 || wRes.Msg.GetData().GetEntry().GetSource() != session1ID {
		t.Fatalf("tool Write = %v, %v", wRes, err)
	}

	// Generic worker child under running main turn gets no memory part and is rejected by MemoryToolService with 216005.
	assertGenericWorkerHasNoMemory(t, h, conv1.Conversation.ID)
	h.emitSessionUpdatedAndComplete(ctx, t, send1.handle, "native-1")
	h.waitIdle(t, conv1.Conversation.ID)

	// Main session 2: frozen index, compaction skips reminder/advance, next turn gets reminder.
	assertSessionTwoReminderAndCompaction(t, h)

	// Deleting session 1 removes its snapshot directory after commit and revokes its token (216011).
	assertSessionDeleteRemovesSnapshotAndRevokesToken(t, h, session1ID, token1)
}

func assertGenericWorkerHasNoMemory(t *testing.T, h *memoryIntegrationHarness, parentID string) {
	t.Helper()
	ctx := t.Context()
	generic, err := h.conv.Sessions.CreateChild(ctx, &convcontract.ChildInput{
		ID: "generic-1", ParentSessionID: parentID, RootSessionID: parentID,
		Provider: convcontract.ProviderCodex, Cwd: t.TempDir(), Title: "Generic worker",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := h.conv.Sessions.Send(ctx, generic.SessionID, &convcontract.SendInput{Text: "Run check"}); err != nil {
		t.Fatal(err)
	}
	genericSend := h.waitSend(t)
	if strings.Contains(genericSend.launch.Instructions, "## Memory") || hasMCPServer(genericSend.launch, "batonai_memory") {
		t.Fatalf("generic worker received memory part: %+v", genericSend.launch)
	}
	genericTok := h.keys.Sign(convcontract.TokenSubject(generic.SessionID))
	gList, err := h.toolCli.List(ctx, connect.NewRequest(&v1.ListRequest{SessionId: generic.SessionID, Token: genericTok}))
	if err != nil || gList.Msg.GetCode() != int32(memorycontract.ErrMemorySessionNotAttached.Code()) {
		t.Fatalf("generic worker List = %v, %v, want 216005", gList, err)
	}
	h.emitSessionUpdatedAndComplete(ctx, t, genericSend.handle, "native-generic")
}

func assertSessionTwoReminderAndCompaction(t *testing.T, h *memoryIntegrationHarness) {
	t.Helper()
	ctx := t.Context()
	conv2, err := h.conv.Conversations.CreateConversation(ctx, &convcontract.CreateInput{
		Provider: convcontract.ProviderCodex,
		First:    new(`{"text":"Start session 2"}`),
	})
	if err != nil {
		t.Fatal(err)
	}
	send2First := h.waitSend(t)
	if !strings.Contains(send2First.launch.Instructions, "feedback/deploy.md") {
		t.Fatalf("session 2 first turn missing frozen entry: %q", send2First.launch.Instructions)
	}
	h.emitSessionUpdatedAndComplete(ctx, t, send2First.handle, "native-2")
	h.waitIdle(t, conv2.Conversation.ID)

	if _, err := h.memories.Memory.WriteMemory(ctx, memorycontract.MemoryAccess{AgentID: agentcontract.RouterID}, &memorycontract.MemoryWrite{
		Path: "reference/runbook", Title: "Runbook", Description: "Ops link", Body: "See docs.",
	}); err != nil {
		t.Fatal(err)
	}

	if _, err := h.conv.Conversations.CompactConversation(ctx, conv2.Conversation.ID, "compact-req-1"); err != nil {
		t.Fatal(err)
	}
	compactSend := h.waitSend(t)
	if strings.Contains(compactSend.text, "<system-reminder>") || hasMCPServer(compactSend.launch, "batonai_memory") {
		t.Fatalf("compaction carried reminder or tools: text=%q launch=%+v", compactSend.text, compactSend.launch)
	}
	h.emitSessionUpdatedAndComplete(ctx, t, compactSend.handle, "")
	h.waitIdle(t, conv2.Conversation.ID)

	if _, err := h.conv.Queue.Submit(ctx, conv2.Conversation.ID, convcontract.SubmitInput{
		Input: `{"text":"Follow up"}`, RequestID: "sub-2",
	}); err != nil {
		t.Fatal(err)
	}
	send2Next := h.waitSend(t)
	if !strings.Contains(send2Next.text, "<system-reminder>") || !strings.Contains(send2Next.text, "+ reference/runbook.md") {
		t.Fatalf("session 2 next turn missing reminder: %q", send2Next.text)
	}
	h.emitSessionUpdatedAndComplete(ctx, t, send2Next.handle, "")
	h.waitIdle(t, conv2.Conversation.ID)
}

func assertSessionDeleteRemovesSnapshotAndRevokesToken(t *testing.T, h *memoryIntegrationHarness, sessionID, token string) {
	t.Helper()
	ctx := t.Context()
	snapDir := filepath.Join(h.paths.Data(), "agents", agentcontract.RouterID, "sessions", sessionID)
	if _, err := os.Stat(snapDir); err != nil {
		t.Fatalf("expected snapshot directory before delete: %v", err)
	}
	if err := h.conv.Conversations.DeleteConversation(ctx, sessionID); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(snapDir); !os.IsNotExist(err) {
		t.Fatalf("snapshot directory still exists after delete: %v", err)
	}
	revokedRes, err := h.toolCli.List(ctx, connect.NewRequest(&v1.ListRequest{SessionId: sessionID, Token: token}))
	if err != nil || revokedRes.Msg.GetCode() != int32(memorycontract.ErrInvalidMemoryToken.Code()) {
		t.Fatalf("deleted session token = %v, %v, want 216011", revokedRes, err)
	}
}

func findMCPServer(t *testing.T, launch *agentrun.Launch, name string) agentrun.MCPServer {
	t.Helper()
	if launch != nil {
		for _, srv := range launch.MCPServers {
			if srv.Name == name {
				return srv
			}
		}
	}
	t.Fatalf("MCP server %q not found in launch %+v", name, launch)
	return agentrun.MCPServer{}
}

func hasMCPServer(launch *agentrun.Launch, name string) bool {
	if launch == nil {
		return false
	}
	for _, srv := range launch.MCPServers {
		if srv.Name == name {
			return true
		}
	}
	return false
}

func readMemoryRPC(t *testing.T, client daemonv1connect.AgentMemoryServiceClient, id, path string) *v1.MemoryEntry {
	t.Helper()
	res, err := client.ReadMemory(t.Context(), connect.NewRequest(&v1.ReadMemoryRequest{AgentId: id, Path: path}))
	if err != nil || res.Msg.GetCode() != 0 {
		t.Fatalf("ReadMemory = %v, %v", res, err)
	}
	return res.Msg.GetData().GetEntry()
}

func writeMemoryDocumentRPC(t *testing.T, client daemonv1connect.AgentMemoryServiceClient, req *v1.WriteMemoryDocumentRequest, code int32) *v1.MemoryEntry {
	t.Helper()
	res, err := client.WriteMemoryDocument(t.Context(), connect.NewRequest(req))
	if err != nil || res.Msg.GetCode() != code || (code != 0 && res.Msg.GetData() != nil) {
		t.Fatalf("WriteMemoryDocument = %v, %v, want code %d", res, err, code)
	}
	return res.Msg.GetData().GetEntry()
}
