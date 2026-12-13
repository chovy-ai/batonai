package sandboxserver_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/chovy-ai/batonai/devtools/internal/sandboxserver"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

const scriptedScenario = `{
  "version": 1,
  "runtime": {"available": true, "version": "fixture"},
  "start": {"native_ref": "fixture"},
  "turns": [
    {"steps": [
      {"emit": "turn.started", "turn_ref": "turn-1"},
      {"emit": "item.started", "item": {"item_id": "reply-1", "kind": "assistant_text"}},
      {"emit": "item.delta", "item_id": "reply-1", "text": "Hello from "},
      {"emit": "item.completed", "item": {"item_id": "reply-1", "kind": "assistant_text", "text": "Hello from cloud sandbox!"}},
      {"emit": "turn.completed", "status": "completed"}
    ]},
    {"steps": [
      {"emit": "turn.started", "turn_ref": "turn-2"},
      {"emit": "item.completed", "item": {"item_id": "reply-2", "kind": "assistant_text", "text": "Resumed after disconnect!"}},
      {"emit": "turn.completed", "status": "completed"}
    ]}
  ]
}`

func TestAgentSandboxStagesE2E(t *testing.T) {
	t.Parallel()

	root := findRepoRoot(t)
	binDir := t.TempDir()
	daemonBin := filepath.Join(binDir, "daemon")
	sandboxBin := filepath.Join(binDir, "agent-sandbox")

	buildBinary(t, filepath.Join(root, "daemon"), daemonBin, []string{"-tags", "dev"}, "./cmd/daemon")
	buildBinary(t, filepath.Join(root, "sandboxes"), sandboxBin, nil, "./cmd/agent")

	t.Run("stage1_invalid_config_exits_2", func(t *testing.T) {
		t.Parallel()
		testInvalidConfigExits2(t, sandboxBin)
	})
	t.Run("stage1_registration_rejected_exits", func(t *testing.T) {
		t.Parallel()
		testRegistrationRejectedExits(t, sandboxBin, daemonBin)
	})
	t.Run("stage1_and_stage2_lifecycle_and_daemon_restart", func(t *testing.T) {
		t.Parallel()
		testLifecycleAndDaemonRestart(t, sandboxBin, daemonBin)
	})
	t.Run("stage3_and_stage4_conversation_stream_resume_and_idle", func(t *testing.T) {
		// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13):
		// the daemon has no conversation service until step 2 rebuilds it.
		t.Skip("business-layer rewrite: conversations return in step 2")
		t.Parallel()
		testConversationStreamResumeAndIdle(t, sandboxBin, daemonBin)
	})
}

func testInvalidConfigExits2(t *testing.T, sandboxBin string) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), sandboxBin)
	cmd.Env = []string{"PATH=" + os.Getenv("PATH")}
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	err := cmd.Run()
	if err == nil {
		t.Fatal("expected non-zero exit for invalid config")
	}
	exitErr, ok := errors.AsType[*exec.ExitError](err)
	if !ok || exitErr.ExitCode() != 2 {
		t.Fatalf("exit code = %v, want 2 (stderr=%s)", err, stderr.String())
	}
	var fatal handshake.Fatal
	if err := json.Unmarshal(bytes.TrimSpace(stdout.Bytes()), &fatal); err != nil {
		t.Fatalf("parse fatal line %q: %v", stdout.String(), err)
	}
	if fatal.Event != handshake.FatalEvent || fatal.Reason != handshake.ConfigInvalid {
		t.Fatalf("unexpected fatal line: %+v", fatal)
	}
}

func testRegistrationRejectedExits(t *testing.T, sandboxBin, daemonBin string) {
	t.Helper()
	authVal := "local-reject-auth"
	fake := startFakeServer(t, sandboxserver.Options{
		Token:         authVal,
		RejectNextReg: true,
	})

	listenAddr := freeAddr(t)
	homeDir := t.TempDir()
	//nolint:gosec // Executes the test-compiled sandbox binary.
	cmd := exec.CommandContext(t.Context(), sandboxBin, "--daemon-bin", daemonBin)
	cmd.Env = sandboxEnv(fake.URL(), authVal, "local-reject-ctrl", listenAddr, homeDir)
	if err := cmd.Run(); err == nil {
		t.Fatal("expected agent-sandbox to exit non-zero on registration rejection")
	}

	reports := fake.StatusReports()
	foundFailed := false
	for _, r := range reports {
		if r.Status == "failed" && r.Reason == "registration_rejected" {
			foundFailed = true
		}
	}
	if !foundFailed {
		t.Fatalf("expected failed registration_rejected status report, got %+v", reports)
	}
}

func testLifecycleAndDaemonRestart(t *testing.T, sandboxBin, daemonBin string) {
	t.Helper()
	authVal := "local-stage2-auth"
	ctrlVal := "local-stage2-ctrl"
	fake := startFakeServer(t, sandboxserver.Options{
		Token:        authVal,
		SandboxID:    "sbx-stage2",
		AllowedKinds: []string{"agent"},
		AllowedProto: 1,
	})

	listenAddr := freeAddr(t)
	homeDir := t.TempDir()
	proc := startSandboxProcess(t, sandboxBin, daemonBin, fake.URL(), authVal, ctrlVal, listenAddr, homeDir, "30s")

	waitCtx, cancel := context.WithTimeout(t.Context(), 25*time.Second)
	defer cancel()
	if _, err := fake.WaitForStatus(waitCtx, func(r sandboxserver.StatusReport) bool {
		return r.Status == "running"
	}); err != nil {
		t.Fatalf("wait for running status: %v (logs=%s)", err, proc.logs())
	}

	assertSandboxLayout(t, homeDir)
	assertUnauthorizedControlKey(t, listenAddr)

	ctrl := sandboxserver.NewControlClient("http://"+listenAddr, ctrlVal)
	statusRes, err := ctrl.GetStatus(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if statusRes.GetCode() != 0 || statusRes.GetData().GetSandboxId() != "sbx-stage2" ||
		statusRes.GetData().GetKind() != "agent" || statusRes.GetData().GetStatus().GetStatus() != "running" {
		t.Fatalf("unexpected GetStatus: %+v", statusRes)
	}

	// Stage 2: SIGKILL local daemon, verify crash detection & auto-restart with new PID.
	assertDaemonCrashAndRestart(waitCtx, t, fake, ctrl)

	// Drain rejects CreateConversation with 400002 while allowing GetInfo.
	if _, err := ctrl.Drain(t.Context()); err != nil {
		t.Fatal(err)
	}
	createRes, err := ctrl.ConversationService().CreateConversation(t.Context(), connect.NewRequest(&daemonv1.CreateConversationRequest{
		Provider: "scripted",
		Cwd:      filepath.Join(homeDir, "workspaces"),
	}))
	if err != nil {
		t.Fatalf("CreateConversation while draining transport error: %v", err)
	}
	if createRes.Msg.GetCode() != 400002 {
		t.Fatalf("CreateConversation while draining code=%d, want 400002", createRes.Msg.GetCode())
	}

	if _, err := ctrl.Shutdown(t.Context()); err != nil {
		t.Fatal(err)
	}
	proc.waitCleanExit(t)
}

func testConversationStreamResumeAndIdle(t *testing.T, sandboxBin, daemonBin string) {
	t.Helper()
	authVal := "local-stage34-auth"
	ctrlVal := "local-stage34-ctrl"
	fake := startFakeServer(t, sandboxserver.Options{
		Token:        authVal,
		SandboxID:    "sbx-stage34",
		AllowedKinds: []string{"agent"},
		AllowedProto: 1,
	})

	homeDir := prepareScriptedDaemonHome(t)
	listenAddr := freeAddr(t)
	proc := startSandboxProcess(t, sandboxBin, daemonBin, fake.URL(), authVal, ctrlVal, listenAddr, homeDir, "350ms")

	waitCtx, cancel := context.WithTimeout(t.Context(), 30*time.Second)
	defer cancel()
	if _, err := fake.WaitForStatus(waitCtx, func(r sandboxserver.StatusReport) bool {
		return r.Status == "running"
	}); err != nil {
		t.Fatalf("wait for running: %v (logs=%s)", err, proc.logs())
	}

	ctrl := sandboxserver.NewControlClient("http://"+listenAddr, ctrlVal)
	assertDisallowedProxyRoutes(t, listenAddr, ctrlVal)
	runProxiedConversationAndResume(t, ctrl, filepath.Join(homeDir, "workspaces"))

	// Stage 4: Once turn 2 is finished and proxied /stream is closed, sandbox must report idle=true.
	if _, err := fake.WaitForStatus(waitCtx, func(r sandboxserver.StatusReport) bool {
		return r.Status == "running" && r.Idle
	}); err != nil {
		t.Fatalf("wait for idle=true after conversation end: %v (reports=%+v)", err, fake.StatusReports())
	}

	if _, err := ctrl.Shutdown(t.Context()); err != nil {
		t.Fatal(err)
	}
	proc.waitCleanExit(t)
}

func startFakeServer(t *testing.T, opts sandboxserver.Options) *sandboxserver.Server {
	t.Helper()
	fake := sandboxserver.New(opts, nil)
	if err := fake.Start(t.Context(), "127.0.0.1:0"); err != nil {
		t.Fatal(err)
	}
	cleanupCtx := context.WithoutCancel(t.Context())
	t.Cleanup(func() {
		if err := fake.Close(cleanupCtx); err != nil {
			t.Errorf("close fake server: %v", err)
		}
	})
	return fake
}

func assertSandboxLayout(t *testing.T, homeDir string) {
	t.Helper()
	for _, sub := range []string{"daemon", "home", "workspaces", "sandbox/agent.jsonl"} {
		if _, err := os.Stat(filepath.Join(homeDir, sub)); err != nil {
			t.Fatalf("expected %s under BATONAI_SANDBOX_HOME: %v", sub, err)
		}
	}
}

func assertUnauthorizedControlKey(t *testing.T, listenAddr string) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, "http://"+listenAddr+"/batonai.sandbox.v1.SandboxService/GetStatus", strings.NewReader(`{}`))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer wrong-key")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	body, readErr := io.ReadAll(res.Body)
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	if readErr != nil {
		t.Fatal(readErr)
	}
	if res.StatusCode != http.StatusUnauthorized || len(body) != 0 {
		t.Fatalf("unauthorized status=%d body=%q, want 401 empty", res.StatusCode, string(body))
	}
}

func assertDaemonCrashAndRestart(ctx context.Context, t *testing.T, fake *sandboxserver.Server, ctrl *sandboxserver.ControlClient) {
	t.Helper()
	info1, err := ctrl.DaemonService().GetInfo(ctx, connect.NewRequest(&daemonv1.GetInfoRequest{}))
	if err != nil {
		t.Fatalf("proxied DaemonService.GetInfo failed: %v", err)
	}
	pid1 := int(info1.Msg.GetData().GetInfo().GetPid())
	if pid1 <= 0 {
		t.Fatalf("invalid daemon pid %d", pid1)
	}
	if err := syscall.Kill(pid1, syscall.SIGKILL); err != nil {
		t.Fatalf("kill daemon pid %d: %v", pid1, err)
	}
	if _, err := fake.WaitForStatus(ctx, func(r sandboxserver.StatusReport) bool {
		return r.Status == "failed" && r.Reason == "runtime_unrecoverable"
	}); err != nil {
		t.Fatalf("wait for failed status after SIGKILL: %v", err)
	}
	if _, err := fake.WaitForLatestStatus(ctx, func(r sandboxserver.StatusReport) bool {
		return r.Status == "running"
	}); err != nil {
		t.Fatalf("wait for running after daemon restart: %v", err)
	}
	pid2 := waitForNewDaemonPID(ctx, t, ctrl, pid1)
	if pid2 == pid1 {
		t.Fatalf("expected new daemon PID after restart, still %d", pid1)
	}
}

func prepareScriptedDaemonHome(t *testing.T) string {
	t.Helper()
	homeDir := t.TempDir()
	daemonHome := filepath.Join(homeDir, "daemon")
	if err := os.MkdirAll(daemonHome, 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(daemonHome, "scenario.json"), []byte(scriptedScenario), 0o600); err != nil {
		t.Fatal(err)
	}
	daemonCfg := `{"dev":{"agent_provider":"scripted","scenario":"scenario.json"}}`
	if err := os.WriteFile(filepath.Join(daemonHome, "daemon.json"), []byte(daemonCfg), 0o600); err != nil {
		t.Fatal(err)
	}
	return homeDir
}

func assertDisallowedProxyRoutes(t *testing.T, listenAddr, ctrlVal string) {
	t.Helper()
	for _, blocked := range []string{
		"/agent/v1/daemon/batonai.lab.v1.LabService/Ping",
		"/agent/v1/daemon/batonai.daemon.v1.MemoryToolService/MarkMemory",
	} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, "http://"+listenAddr+blocked, strings.NewReader(`{}`))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+ctrlVal)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if err := res.Body.Close(); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != http.StatusForbidden {
			t.Fatalf("blocked route %s status=%d, want 403", blocked, res.StatusCode)
		}
	}
}

func runProxiedConversationAndResume(t *testing.T, ctrl *sandboxserver.ControlClient, cwd string) {
	t.Helper()
	createRes, err := ctrl.ConversationService().CreateConversation(t.Context(), connect.NewRequest(&daemonv1.CreateConversationRequest{
		Provider: "scripted",
		Cwd:      cwd,
	}))
	if err != nil || createRes.Msg.GetCode() != 0 {
		t.Fatalf("CreateConversation failed: err=%v res=%+v", err, createRes)
	}
	convID := createRes.Msg.GetData().GetConversation().GetConversationId()
	convTopic := "conversation/" + convID

	ws1 := dialStreamOrFatal(t, ctrl)
	sendClientJSONFrame(t, ws1, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Subscribe{Subscribe: &daemonv1.Subscribe{Topics: []string{convTopic}}},
	})
	sendClientJSONFrame(t, ws1, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Resume{Resume: &daemonv1.Resume{AfterSeq: 0}},
	})
	waitSubscribed(t, ws1)

	submit1, err := ctrl.ConversationService().Submit(t.Context(), connect.NewRequest(&daemonv1.SubmitRequest{
		ConversationId: convID,
		Item:           `{"text":"hi cloud"}`,
	}))
	if err != nil || submit1.Msg.GetCode() != 0 {
		t.Fatalf("Submit turn 1 failed: err=%v res=%+v", err, submit1)
	}
	lastSeq := waitForEventPayload(t, ws1, convTopic, "Hello from cloud sandbox!")
	if err := ws1.Close(); err != nil {
		t.Fatal(err)
	}

	submit2, err := ctrl.ConversationService().Submit(t.Context(), connect.NewRequest(&daemonv1.SubmitRequest{
		ConversationId: convID,
		Item:           `{"text":"second turn"}`,
	}))
	if err != nil || submit2.Msg.GetCode() != 0 {
		t.Fatalf("Submit turn 2 failed: err=%v res=%+v", err, submit2)
	}

	ws2 := dialStreamOrFatal(t, ctrl)
	sendClientJSONFrame(t, ws2, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Subscribe{Subscribe: &daemonv1.Subscribe{Topics: []string{convTopic}}},
	})
	sendClientJSONFrame(t, ws2, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Resume{Resume: &daemonv1.Resume{AfterSeq: lastSeq}},
	})
	_ = waitForEventPayload(t, ws2, convTopic, "Resumed after disconnect!")
	if err := ws2.Close(); err != nil {
		t.Fatal(err)
	}
}

func dialStreamOrFatal(t *testing.T, ctrl *sandboxserver.ControlClient) *websocket.Conn {
	t.Helper()
	ws, res, err := ctrl.DialDaemonStream(t.Context(), "batonai.v1.json")
	if res != nil && res.Body != nil {
		if closeErr := res.Body.Close(); closeErr != nil {
			t.Fatal(closeErr)
		}
	}
	if err != nil {
		t.Fatalf("DialDaemonStream: %v", err)
	}
	return ws
}

type sandboxProc struct {
	cmd     *exec.Cmd
	out     *lockedBuffer
	done    chan struct{}
	exitErr error
}

func startSandboxProcess(
	t *testing.T,
	sandboxBin, daemonBin, serverURL, token, controlKey, listenAddr, homeDir, idleGrace string,
) *sandboxProc {
	t.Helper()
	//nolint:gosec // Executes the test-compiled sandbox binary in a temp directory.
	cmd := exec.CommandContext(context.WithoutCancel(t.Context()), sandboxBin,
		"--daemon-bin", daemonBin,
		"--idle-grace", idleGrace,
	)
	cmd.Env = sandboxEnv(serverURL, token, controlKey, listenAddr, homeDir)
	out := &lockedBuffer{}
	cmd.Stdout = out
	cmd.Stderr = out
	if err := cmd.Start(); err != nil {
		t.Fatalf("start sandbox binary: %v", err)
	}
	p := &sandboxProc{cmd: cmd, out: out, done: make(chan struct{})}
	go func() {
		p.exitErr = cmd.Wait()
		close(p.done)
	}()
	t.Cleanup(func() {
		select {
		case <-p.done:
			return
		default:
		}
		if err := cmd.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
			t.Errorf("kill leftover sandbox: %v", err)
		}
		<-p.done
	})
	return p
}

func (p *sandboxProc) waitCleanExit(t *testing.T) {
	t.Helper()
	timer := time.NewTimer(15 * time.Second)
	defer timer.Stop()
	select {
	case <-p.done:
		if p.exitErr != nil {
			t.Fatalf("sandbox exited with error: %v\nlogs:\n%s", p.exitErr, p.logs())
		}
	case <-timer.C:
		t.Fatalf("timed out waiting for sandbox exit\nlogs:\n%s", p.logs())
	}
}

func (p *sandboxProc) logs() string { return p.out.String() }

type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func waitForNewDaemonPID(ctx context.Context, t *testing.T, ctrl *sandboxserver.ControlClient, oldPID int) int {
	t.Helper()
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	for {
		res, err := ctrl.DaemonService().GetInfo(ctx, connect.NewRequest(&daemonv1.GetInfoRequest{}))
		if err == nil && res.Msg.GetCode() == 0 {
			pid := int(res.Msg.GetData().GetInfo().GetPid())
			if pid > 0 && pid != oldPID {
				return pid
			}
		}
		select {
		case <-ctx.Done():
			t.Fatalf("timed out waiting for new daemon PID (old=%d): %v", oldPID, ctx.Err())
		case <-ticker.C:
		}
	}
}

func sendClientJSONFrame(t *testing.T, conn *websocket.Conn, frame *daemonv1.ClientFrame) {
	t.Helper()
	data, err := (protojson.MarshalOptions{UseProtoNames: true}).Marshal(frame)
	if err != nil {
		t.Fatal(err)
	}
	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		t.Fatal(err)
	}
}

func waitSubscribed(t *testing.T, conn *websocket.Conn) {
	t.Helper()
	if err := conn.SetReadDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatal(err)
	}
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("read subscribed frame: %v", err)
		}
		var frame daemonv1.ServerFrame
		if err := protojson.Unmarshal(data, &frame); err != nil {
			t.Fatal(err)
		}
		if frame.GetSubscribed() != nil {
			return
		}
	}
}

func waitForEventPayload(t *testing.T, conn *websocket.Conn, topic, needle string) uint64 {
	t.Helper()
	if err := conn.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		t.Fatal(err)
	}
	var lastSeq uint64
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("read stream event waiting for %q: %v", needle, err)
		}
		var frame daemonv1.ServerFrame
		if err := protojson.Unmarshal(data, &frame); err != nil {
			t.Fatal(err)
		}
		if frame.GetSeq() > lastSeq {
			lastSeq = frame.GetSeq()
		}
		if evt := frame.GetEvent(); evt != nil && evt.GetTopic() == topic && strings.Contains(evt.GetPayload(), needle) {
			return lastSeq
		}
	}
}

func sandboxEnv(serverURL, token, controlKey, listenAddr, homeDir string) []string {
	return append(os.Environ(),
		"BATONAI_SERVER_URL="+serverURL,
		"BATONAI_SANDBOX_TOKEN="+token,
		"BATONAI_SANDBOX_CONTROL_KEY="+controlKey,
		"BATONAI_SANDBOX_LISTEN="+listenAddr,
		"BATONAI_SANDBOX_HOME="+homeDir,
	)
}

func freeAddr(t *testing.T) string {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr, ok := ln.Addr().(*net.TCPAddr)
	if !ok {
		t.Fatal("expected TCPAddr")
	}
	port := addr.Port
	if err := ln.Close(); err != nil {
		t.Fatal(err)
	}
	return net.JoinHostPort("127.0.0.1", strconv.Itoa(port))
}

func findRepoRoot(t *testing.T) string {
	t.Helper()
	dir, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.work")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			t.Fatal("could not locate repository root containing go.work")
		}
		dir = parent
	}
}

func buildBinary(t *testing.T, modDir, outPath string, extraFlags []string, pkg string) {
	t.Helper()
	args := append([]string{"build"}, extraFlags...)
	args = append(args, "-o", outPath, pkg)
	//nolint:gosec // Builds workspace Go binaries during E2E tests.
	cmd := exec.CommandContext(t.Context(), "go", args...)
	cmd.Dir = modDir
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("go build %s in %s failed: %v\n%s", pkg, modDir, err, string(out))
	}
}
