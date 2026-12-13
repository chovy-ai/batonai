package antigravity

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"go.uber.org/mock/gomock"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processtest"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestParseACPModels(t *testing.T) {
	t.Parallel()
	raw := `{
		"sessionId": "s1",
		"models": {
			"currentModelId": "gemini-3.1-pro-high",
			"availableModels": [
				{"modelId": "gemini-3.1-pro-low", "name": "Gemini 3.1 Pro (Low)"},
				{"modelId": "gemini-3.1-pro-high", "name": "Gemini 3.1 Pro (High)"},
				{"modelId": "claude-opus-4-6-medium", "name": "Claude Opus 4.6 (Medium)"}
			]
		},
		"configOptions": [
			{
				"id": "model",
				"category": "model",
				"currentValue": "gemini-3.1-pro",
				"options": [
					{"value": "gemini-3.1-pro", "name": "Gemini 3.1 Pro", "description": "Flagship"},
					{"value": "claude-opus-4-6", "name": "Claude Opus 4.6"}
				]
			},
			{
				"id": "thought_level",
				"category": "thought_level",
				"currentValue": "high",
				"options": [
					{"value": "low", "name": "Low"},
					{"value": "high", "name": "High"}
				]
			}
		],
		"_meta": {"antigravity": {"tier": {"id": "pro", "name": "Pro"}}}
	}`
	var resp acpSessionResult
	if err := json.Unmarshal([]byte(raw), &resp); err != nil {
		t.Fatalf("unmarshal: %v", err)
	}
	if got := resp.tierName(); got != "Pro" {
		t.Fatalf("tier = %q, want Pro", got)
	}
	models := parseACPModels(&resp)
	if len(models) != 2 {
		t.Fatalf("len(models) = %d, want 2", len(models))
	}
	if models[0].ID != "gemini-3.1-pro" || !models[0].Default || models[0].DefaultReasoningEffort != "high" || len(models[0].ReasoningEfforts) != 2 {
		t.Fatalf("unexpected first model: %+v", models[0])
	}
	if models[1].ID != "claude-opus-4-6" || models[1].Default || models[1].DefaultReasoningEffort != "medium" || len(models[1].ReasoningEfforts) != 1 {
		t.Fatalf("unexpected second model: %+v", models[1])
	}
}

func TestOpenForkReturnsNativeForkUnsupported(t *testing.T) {
	t.Parallel()
	a := New(nil, clock.System{}, idgen.UUIDv7{}, config.AgentCLI{}, slog.New(slog.DiscardHandler))
	_, err := a.Open(t.Context(), &adapterkit.OpenSpec{
		Provider: agentrun.ProviderAntigravity,
		Cwd:      t.TempDir(),
		Fork:     &adapterkit.ForkSource{Ref: `{"session":"s1"}`, TurnRef: "t1"},
	}, func(*agentrun.Event) {})
	if !errors.Is(err, adapterkit.ErrNativeForkUnsupported) {
		t.Fatalf("err = %v, want ErrNativeForkUnsupported", err)
	}
}

func TestServerExitedEmitsTurnCompletedBeforeSessionFailed(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	c := &acpConn{
		logger: slog.New(slog.DiscardHandler),
		emit:   func(ev *agentrun.Event) { events = append(events, ev) },
		turn:   acpTurn{seq: 1, ref: "turn-1", running: true},
	}
	c.serverExited(errors.New("eof"))
	if len(events) != 2 {
		t.Fatalf("len(events) = %d, want 2: %+v", len(events), events)
	}
	if events[0].Type != agentrun.EventTurnCompleted || events[0].TurnStatus != agentrun.TurnFailed || events[0].TurnRef != "turn-1" {
		t.Fatalf("events[0] = %+v", events[0])
	}
	if events[1].Type != agentrun.EventSessionFailed {
		t.Fatalf("events[1] = %+v", events[1])
	}
}

func TestToolAllowedNormalization(t *testing.T) {
	t.Parallel()
	allowed := []string{"mcp__batonai_delegation__delegation_create", "Read"}
	if !toolAllowed(allowed, "mcp__batonai_delegation__delegation_create") {
		t.Fatal("exact match should be allowed")
	}
	if !toolAllowed(allowed, "batonai_delegation/delegation_create") {
		t.Fatal("slash-normalized MCP match should be allowed")
	}
	if !toolAllowed(allowed, "batonai_delegation:delegation_create") {
		t.Fatal("colon-normalized MCP match should be allowed")
	}
	if toolAllowed(allowed, "Write") {
		t.Fatal("unlisted tool should not be allowed")
	}
}

func TestACPMCPServersEncoding(t *testing.T) {
	t.Parallel()
	got := acpMCPServers([]agentrun.MCPServer{
		{Name: "local", Command: "/bin/echo", Args: []string{"hi"}, Env: map[string]string{"B": "2", "A": "1"}},
		{Name: "remote", URL: "https://example.com/mcp"},
	})
	if len(got) != 2 {
		t.Fatalf("len = %d, want 2", len(got))
	}
	env, ok := got[0]["env"].([]map[string]string)
	if !ok || len(env) != 2 || env[0]["name"] != "A" || env[1]["name"] != "B" {
		t.Fatalf("unexpected stdio env: %#v", got[0]["env"])
	}
	if got[1]["type"] != "http" || got[1]["url"] != "https://example.com/mcp" {
		t.Fatalf("unexpected http server: %#v", got[1])
	}
}

func TestAdapterEndToEndWithFakeACPServer(t *testing.T) {
	t.Parallel()
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	a, recorder := newFakeAdapterFixture(t)
	assertProbeAndDiscovery(ctx, t, a)
	assertPromptAndPermissionFlow(ctx, t, a)
	assertTitleAndManagedHome(ctx, t, a, recorder)
}

type spawnRecorder struct {
	mu   sync.Mutex
	args [][]string
}

func (r *spawnRecorder) record(args []string) {
	r.mu.Lock()
	r.args = append(r.args, slices.Clone(args))
	r.mu.Unlock()
}

func (r *spawnRecorder) hasPair(flag, value string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, args := range r.args {
		if slices.Contains(args, flag) && slices.Contains(args, value) {
			return true
		}
	}
	return false
}

func newFakeAdapterFixture(t *testing.T) (*Adapter, *spawnRecorder) {
	t.Helper()
	bin, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	recorder := &spawnRecorder{}
	var (
		mu        sync.Mutex
		procSeq   int
		fakeProcs = make(map[string]*fakeACPProc)
	)
	baseCtx := context.WithoutCancel(t.Context())
	procs := processtest.NewMockManager(gomock.NewController(t))
	procs.EXPECT().Start(gomock.Any(), gomock.Any(), gomock.Any()).AnyTimes().
		DoAndReturn(func(_ context.Context, spec *process.Spec, sink process.Sink) (process.Handle, error) {
			mu.Lock()
			procSeq++
			id := "proc-" + strconv.Itoa(procSeq)
			mu.Unlock()
			recorder.record(spec.Args)
			if slices.Contains(spec.Args, "--version") {
				return startVersionProbeProc(baseCtx, id, sink), nil
			}
			fp := newFakeACPProc(baseCtx, id, sink)
			mu.Lock()
			fakeProcs[id] = fp
			mu.Unlock()
			return process.Handle{
				ID: id, Stdin: fp.stdinW, Stdout: fp.stdoutR, Stderr: io.NopCloser(strings.NewReader("")),
			}, nil
		})
	procs.EXPECT().Signal(gomock.Any(), gomock.Any(), gomock.Any()).AnyTimes().
		DoAndReturn(func(sigCtx context.Context, id string, _ process.Signal) error {
			mu.Lock()
			fp := fakeProcs[id]
			mu.Unlock()
			if fp != nil {
				fp.stop(sigCtx)
			}
			return nil
		})

	localHome := t.TempDir()
	localAgents := t.TempDir()
	writeSkillFixture(t, filepath.Join(localHome, "skills", "local-skill"), "local-skill", "A local skill")
	writeSkillFixture(t, filepath.Join(localAgents, "skills", "shared-skill"), "shared-skill", "A shared skill")

	a := New(procs, clock.System{}, idgen.UUIDv7{}, config.AgentCLI{
		Path:            bin,
		LocalHome:       localHome,
		LocalAgentsHome: localAgents,
	}, slog.New(slog.DiscardHandler))
	t.Cleanup(func() {
		stopCtx, stopCancel := context.WithTimeout(baseCtx, time.Second)
		defer stopCancel()
		if err := a.Stop(stopCtx); err != nil {
			t.Errorf("stop adapter: %v", err)
		}
	})
	return a, recorder
}

func startVersionProbeProc(ctx context.Context, id string, sink process.Sink) process.Handle {
	r, w := io.Pipe()
	go func() {
		_, writeErr := w.Write([]byte("1.5.0\n"))
		closeErr := w.Close()
		exitErr := sink.OnExit(ctx, id, process.ExitStatus{})
		if errors.Join(writeErr, closeErr, exitErr) != nil {
			return
		}
	}()
	return process.Handle{
		ID: id, Stdin: nopWriteCloser{}, Stdout: r, Stderr: io.NopCloser(strings.NewReader("")),
	}
}

func assertProbeAndDiscovery(ctx context.Context, t *testing.T, a *Adapter) {
	t.Helper()
	rt, err := a.Probe(ctx)
	if err != nil || !rt.Available || rt.Version != "1.5.0" {
		t.Fatalf("Probe = (%+v, %v), want available 1.5.0", rt, err)
	}
	skills, err := a.RuntimeSkills(ctx)
	if err != nil {
		t.Fatalf("RuntimeSkills: %v", err)
	}
	names := make([]string, 0, len(skills))
	for _, s := range skills {
		names = append(names, s.Name)
	}
	if !slices.Contains(names, "local-skill") || !slices.Contains(names, "shared-skill") {
		t.Fatalf("RuntimeSkills = %v, want local-skill and shared-skill", names)
	}
	models, err := a.Models(ctx)
	if err != nil || len(models) != 1 || models[0].ID != "gemini-3.1-pro" {
		t.Fatalf("Models = (%+v, %v)", models, err)
	}
	usage, err := a.ReadAccountUsage(ctx, agentrun.UsageScope{})
	if err != nil || usage.Plan != "Pro" || !usage.Unavailable {
		t.Fatalf("ReadAccountUsage = (%+v, %v)", usage, err)
	}
}

func assertPromptAndPermissionFlow(ctx context.Context, t *testing.T, a *Adapter) {
	t.Helper()
	var (
		evMu   sync.Mutex
		events []*agentrun.Event
		turnCh = make(chan *agentrun.Event, 4)
		reqCh  = make(chan *agentrun.Interaction, 4)
	)
	emit := func(ev *agentrun.Event) {
		evMu.Lock()
		events = append(events, ev)
		evMu.Unlock()
		if ev.Type == agentrun.EventTurnCompleted {
			turnCh <- ev
		}
		if ev.Type == agentrun.EventInteractionRequested && ev.Interaction != nil {
			reqCh <- ev.Interaction
		}
	}
	conn, err := a.Open(ctx, &adapterkit.OpenSpec{
		Session:         "sess-1",
		Provider:        agentrun.ProviderAntigravity,
		Cwd:             t.TempDir(),
		Model:           "gemini-3.1-pro",
		ReasoningEffort: "high",
		PermissionMode:  agentrun.PermissionModeDefault,
		Instructions:    "Be concise.",
	}, emit)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() {
		if closeErr := conn.Close(ctx); closeErr != nil {
			t.Errorf("close conn: %v", closeErr)
		}
	})
	if steerErr := conn.Steer(ctx, &agentrun.Input{Text: "hi"}); !errors.Is(steerErr, agentrun.ErrInvalid) {
		t.Fatalf("Steer err = %v, want ErrInvalid", steerErr)
	}
	if sendErr := conn.Send(ctx, &agentrun.Input{Text: "ask-permission"}); sendErr != nil {
		t.Fatalf("Send: %v", sendErr)
	}
	approvePermissionRequest(ctx, t, conn, reqCh)
	assertTurnCompletedWithUsage(ctx, t, turnCh)
	evMu.Lock()
	assertCompletedItems(t, events)
	evMu.Unlock()
}

func approvePermissionRequest(ctx context.Context, t *testing.T, conn adapterkit.Conn, reqCh <-chan *agentrun.Interaction) {
	t.Helper()
	select {
	case req := <-reqCh:
		if req.Approval == nil || req.Approval.Tool != "run_command" {
			t.Fatalf("unexpected approval request: %+v", req)
		}
		if respErr := conn.Respond(ctx, req.ID, agentrun.Response{Status: agentrun.InteractionApproved}); respErr != nil {
			t.Fatalf("Respond: %v", respErr)
		}
	case <-ctx.Done():
		t.Fatal("timed out waiting for permission request")
	}
}

func assertTurnCompletedWithUsage(ctx context.Context, t *testing.T, turnCh <-chan *agentrun.Event) {
	t.Helper()
	select {
	case done := <-turnCh:
		if done.TurnStatus != agentrun.TurnCompleted {
			t.Fatalf("TurnStatus = %q, want completed (failure=%v)", done.TurnStatus, done.Failure)
		}
		if done.Usage == nil || done.Usage.InputTokens != 12 || done.Usage.OutputTokens != 7 || done.Usage.Context == nil || done.Usage.Context.UsedTokens != 19 {
			t.Fatalf("unexpected usage: %+v", done.Usage)
		}
	case <-ctx.Done():
		t.Fatal("timed out waiting for turn completion")
	}
}

func assertCompletedItems(t *testing.T, events []*agentrun.Event) {
	t.Helper()
	var sawThought, sawCmd, sawText bool
	for _, ev := range events {
		if ev.Type != agentrun.EventItemCompleted || ev.Item == nil {
			continue
		}
		switch ev.Item.Kind {
		case agentrun.ItemReasoning:
			sawThought = ev.Item.Text != nil && *ev.Item.Text == "thinking..."
		case agentrun.ItemCommand:
			sawCmd = ev.Item.Command == "echo hi" && ev.Item.Status == agentrun.ItemCompleted
		case agentrun.ItemAssistantText:
			sawText = ev.Item.Text != nil && *ev.Item.Text == "done!"
		case agentrun.ItemFileChange, agentrun.ItemToolCall, agentrun.ItemImage,
			agentrun.ItemCompaction, agentrun.ItemBackgroundTask, agentrun.ItemDelegation, agentrun.ItemError:
		}
	}
	if !sawThought || !sawCmd || !sawText {
		t.Fatalf("missing expected completed items: thought=%v cmd=%v text=%v", sawThought, sawCmd, sawText)
	}
}

func assertTitleAndManagedHome(ctx context.Context, t *testing.T, a *Adapter, recorder *spawnRecorder) {
	t.Helper()
	title, err := a.GenerateTitle(ctx, "gemini-3.1-pro", "Fix antigravity acp adapter tests")
	if err != nil || title != "Antigravity ACP Test" {
		t.Fatalf("GenerateTitle = (%q, %v)", title, err)
	}
	agentHome := filepath.Join(t.TempDir(), "agent-home")
	ownedConn, err := a.Open(ctx, &adapterkit.OpenSpec{
		Session:        "sess-agent",
		Provider:       agentrun.ProviderAntigravity,
		Cwd:            t.TempDir(),
		Home:           agentHome,
		PermissionMode: agentrun.PermissionModeFullAccess,
	}, func(*agentrun.Event) {})
	if err != nil {
		t.Fatalf("Open managed home: %v", err)
	}
	if !ownedConn.OwnsProcess() {
		t.Fatal("managed home conn should own its process")
	}
	if _, statErr := os.Lstat(filepath.Join(agentHome, "skills", "local-skill")); statErr != nil {
		t.Fatalf("expected symlinked local-skill in agent home: %v", statErr)
	}
	if !recorder.hasPair("--gemini-dir", agentHome) {
		t.Fatalf("expected --gemini-dir %s in spawn args", agentHome)
	}
	if closeErr := ownedConn.Close(ctx); closeErr != nil {
		t.Fatalf("close managed conn: %v", closeErr)
	}
}

func writeSkillFixture(t *testing.T, dir, name, desc string) {
	t.Helper()
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatalf("mkdir skill: %v", err)
	}
	content := fmt.Sprintf("---\nname: %s\ndescription: %s\n---\n\nbody\n", name, desc)
	if err := os.WriteFile(filepath.Join(dir, "SKILL.md"), []byte(content), 0o600); err != nil {
		t.Fatalf("write SKILL.md: %v", err)
	}
}

type nopWriteCloser struct{}

func (nopWriteCloser) Write(p []byte) (int, error) { return len(p), nil }
func (nopWriteCloser) Close() error                { return nil }

type fakePendingPerm struct {
	promptID json.RawMessage
	sid      string
}

type fakeACPProc struct {
	ctx        context.Context
	id         string
	sink       process.Sink
	stdinR     *io.PipeReader
	stdinW     *io.PipeWriter
	stdoutR    *io.PipeReader
	stdoutW    *io.PipeWriter
	stopOnce   sync.Once
	writeMu    sync.Mutex
	sessionSeq int
	perms      map[string]fakePendingPerm
}

func newFakeACPProc(ctx context.Context, id string, sink process.Sink) *fakeACPProc {
	stdinR, stdinW := io.Pipe()
	stdoutR, stdoutW := io.Pipe()
	fp := &fakeACPProc{
		ctx:     ctx,
		id:      id,
		sink:    sink,
		stdinR:  stdinR,
		stdinW:  stdinW,
		stdoutR: stdoutR,
		stdoutW: stdoutW,
		perms:   make(map[string]fakePendingPerm),
	}
	go fp.serve()
	return fp
}

func (fp *fakeACPProc) stop(ctx context.Context) {
	fp.stopOnce.Do(func() {
		if errors.Join(fp.stdinR.Close(), fp.stdoutW.Close(), fp.sink.OnExit(ctx, fp.id, process.ExitStatus{})) != nil {
			return
		}
	})
}

func (fp *fakeACPProc) send(v any) {
	data, err := json.Marshal(v)
	if err != nil {
		return
	}
	fp.writeMu.Lock()
	defer fp.writeMu.Unlock()
	if _, err := fp.stdoutW.Write(append(data, '\n')); err != nil {
		return
	}
}

func (fp *fakeACPProc) serve() {
	defer fp.stop(fp.ctx)
	scanner := bufio.NewScanner(fp.stdinR)
	scanner.Buffer(make([]byte, 0, 64*1024), 4*1024*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		var msg struct {
			ID     json.RawMessage `json:"id"`
			Method string          `json:"method"`
			Params json.RawMessage `json:"params"`
		}
		if err := json.Unmarshal([]byte(line), &msg); err != nil {
			continue
		}
		if msg.Method == "" {
			fp.handlePermissionReply(msg.ID)
			continue
		}
		fp.handleRequest(msg.ID, msg.Method, msg.Params)
	}
}

func (fp *fakeACPProc) handlePermissionReply(id json.RawMessage) {
	key := string(id)
	p, ok := fp.perms[key]
	if !ok {
		return
	}
	delete(fp.perms, key)
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"method":  "session/update",
		"params": map[string]any{
			"sessionId": p.sid,
			"update": map[string]any{
				"sessionUpdate": "tool_call_update",
				"toolCallId":    "tc-1",
				"status":        "completed",
				"rawOutput":     map[string]any{"output": "hi", "exitCode": 0},
			},
		},
	})
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"method":  "session/update",
		"params": map[string]any{
			"sessionId": p.sid,
			"update": map[string]any{
				"sessionUpdate": "agent_message_chunk",
				"content":       map[string]any{"type": "text", "text": "done!"},
			},
		},
	})
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"method":  "session/update",
		"params": map[string]any{
			"sessionId": p.sid,
			"update": map[string]any{
				"sessionUpdate": "usage_update",
				"size":          1000,
				"used":          19,
			},
		},
	})
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"id":      p.promptID,
		"result": map[string]any{
			"stopReason": "end_turn",
			"usage":      map[string]any{"inputTokens": 12, "outputTokens": 7, "totalTokens": 19},
		},
	})
}

func (fp *fakeACPProc) handleRequest(id json.RawMessage, method string, params json.RawMessage) {
	switch method {
	case "initialize":
		fp.send(map[string]any{
			"jsonrpc": "2.0",
			"id":      id,
			"result":  map[string]any{"protocolVersion": 1, "agentInfo": map[string]any{"name": "antigravity-acp", "version": "1.5.0"}},
		})
	case "session/new", "session/resume":
		fp.handleSessionOpen(id, params)
	case "session/set_config_option":
		fp.send(map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{"configOptions": []any{}}})
	case "session/close":
		fp.send(map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{}})
	case "session/prompt":
		fp.handlePrompt(id, params)
	}
}

func (fp *fakeACPProc) handleSessionOpen(id, params json.RawMessage) {
	fp.sessionSeq++
	var p struct {
		SessionID string `json:"sessionId"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		return
	}
	sid := p.SessionID
	if sid == "" {
		sid = "acp-" + strconv.Itoa(fp.sessionSeq)
	}
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"id":      id,
		"result": map[string]any{
			"sessionId": sid,
			"configOptions": []any{
				map[string]any{
					"id": "model", "category": "model", "currentValue": "gemini-3.1-pro",
					"options": []any{map[string]any{"value": "gemini-3.1-pro", "name": "Gemini 3.1 Pro"}},
				},
				map[string]any{
					"id": "thought_level", "category": "thought_level", "currentValue": "high",
					"options": []any{
						map[string]any{"value": "low", "name": "Low"},
						map[string]any{"value": "high", "name": "High"},
					},
				},
			},
			"_meta": map[string]any{"antigravity": map[string]any{"tier": "Pro"}},
		},
	})
}

func (fp *fakeACPProc) handlePrompt(id, params json.RawMessage) {
	var p struct {
		SessionID string `json:"sessionId"`
		Prompt    []struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"prompt"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		return
	}
	var text strings.Builder
	for _, b := range p.Prompt {
		if b.Type == "text" {
			text.WriteString(b.Text)
		}
	}
	switch {
	case strings.Contains(text.String(), "first_user_message"):
		fp.send(map[string]any{
			"jsonrpc": "2.0",
			"method":  "session/update",
			"params": map[string]any{
				"sessionId": p.SessionID,
				"update": map[string]any{
					"sessionUpdate": "agent_message_chunk",
					"content":       map[string]any{"type": "text", "text": "Antigravity ACP Test"},
				},
			},
		})
		fp.send(map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{"stopReason": "end_turn"}})
	case text.String() == "ask-permission":
		fp.sendPermissionPrompt(id, p.SessionID)
	default:
		fp.send(map[string]any{"jsonrpc": "2.0", "id": id, "result": map[string]any{"stopReason": "end_turn"}})
	}
}

func (fp *fakeACPProc) sendPermissionPrompt(promptID json.RawMessage, sid string) {
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"method":  "session/update",
		"params": map[string]any{
			"sessionId": sid,
			"update": map[string]any{
				"sessionUpdate": "agent_thought_chunk",
				"content":       map[string]any{"type": "text", "text": "thinking..."},
			},
		},
	})
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"method":  "session/update",
		"params": map[string]any{
			"sessionId": sid,
			"update": map[string]any{
				"sessionUpdate": "tool_call",
				"toolCallId":    "tc-1",
				"title":         "run_command",
				"kind":          "execute",
				"status":        "in_progress",
				"rawInput":      map[string]any{"command": "echo hi"},
			},
		},
	})
	permID := 9000 + fp.sessionSeq
	fp.perms[strconv.Itoa(permID)] = fakePendingPerm{promptID: slices.Clone(promptID), sid: sid}
	fp.send(map[string]any{
		"jsonrpc": "2.0",
		"id":      permID,
		"method":  "session/request_permission",
		"params": map[string]any{
			"sessionId": sid,
			"toolCall": map[string]any{
				"toolCallId": "tc-1",
				"title":      "run_command",
				"kind":       "execute",
				"rawInput":   map[string]any{"command": "echo hi"},
			},
			"options": []any{
				map[string]any{"optionId": "allow_once", "name": "Allow once", "kind": "allow_once"},
				map[string]any{"optionId": "reject_once", "name": "Reject once", "kind": "reject_once"},
			},
		},
	})
}
