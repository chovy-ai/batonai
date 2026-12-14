package main

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	"github.com/chovy-ai/batonai/devtools/internal/lab"
	labv1 "github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

// tools holds the dev and release daemon directories and the batonlab executable.
type tools struct{ dev, release, lab string }

// TestLabAcceptance covers the 12.10 acceptance rows with real daemon, batonlab and batonctl code paths.
func TestLabAcceptance(t *testing.T) {
	t.Parallel()
	bin := buildTools(t)
	t.Run("parallel instances stay isolated", func(t *testing.T) { t.Parallel(); testParallelInstances(t, bin) })
	t.Run("killed batonlab stops and retains its daemons", func(t *testing.T) { t.Parallel(); testLabCrash(t, bin) })
	t.Run("expired lease stops the instance", func(t *testing.T) { t.Parallel(); testLeaseExpiry(t, bin) })
	t.Run("release build has no reflection", func(t *testing.T) { t.Parallel(); testReleaseMethods(t, bin) })
}

func buildTools(t *testing.T) tools {
	t.Helper()
	dir := t.TempDir()
	bin := tools{dev: filepath.Join(dir, "dev"), release: filepath.Join(dir, "release"), lab: filepath.Join(dir, "lab")}
	daemonModule := filepath.Join("..", "..", "..", "..", "daemon")
	dev := exec.CommandContext(t.Context(), "go", "install", "-tags", "dev", "./cmd/daemon")
	dev.Dir, dev.Env = daemonModule, append(os.Environ(), "GOBIN="+bin.dev)
	release := exec.CommandContext(t.Context(), "go", "install",
		"-ldflags", "-X github.com/chovy-ai/batonai/shared/buildinfo.Channel=release", "./cmd/daemon")
	release.Dir, release.Env = daemonModule, append(os.Environ(), "GOBIN="+bin.release)
	labCmd := exec.CommandContext(t.Context(), "go", "install", "./cmd/batonlab")
	labCmd.Dir, labCmd.Env = filepath.Join("..", ".."), append(os.Environ(), "GOBIN="+bin.lab)
	for _, cmd := range []*exec.Cmd{dev, release, labCmd} {
		if output, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("build %v: %v: %s", cmd.Args, err, output)
		}
	}
	bin.lab = filepath.Join(bin.lab, "batonlab")
	return bin
}

// labRoot returns a short lab home so the socket stays under the Unix path limit; it is kept when the test fails.
func labRoot(t *testing.T) string {
	t.Helper()
	root, err := shortTempDir()
	if err != nil {
		t.Fatal(err)
	}
	if len(filepath.Join(root, "lab.sock")) > 100 {
		t.Fatalf("lab socket path is too long: %s", root)
	}
	t.Cleanup(func() {
		if t.Failed() {
			t.Logf("retained lab home at %s", root)
			return
		}
		if err := os.RemoveAll(root); err != nil {
			t.Error(err)
		}
	})
	return root
}

// shortTempDir is used instead of t.TempDir, whose macOS path exceeds the Unix socket limit.
func shortTempDir() (string, error) {
	dir, err := os.MkdirTemp("", "bl")
	if err != nil {
		return "", fmt.Errorf("create short lab home: %w", err)
	}
	return dir, nil
}

// spawnLab starts batonlab for root and returns once its socket answers. Test cancellation sends SIGTERM.
func spawnLab(t *testing.T, binary, root string) *exec.Cmd {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), binary)
	cmd.Env = append(os.Environ(), "BATONAI_LAB_HOME="+root)
	cmd.Cancel = func() error { return cmd.Process.Signal(syscall.SIGTERM) }
	cmd.WaitDelay = 2 * handshake.ExitBudget
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		// Wait reports the canceled context once SIGTERM was sent; the exit status shows the shutdown result.
		if cmd.ProcessState == nil {
			if err := cmd.Wait(); err != nil && !errors.Is(err, context.Canceled) {
				t.Errorf("stop batonlab: %v", err)
			}
			if !cmd.ProcessState.Success() {
				t.Errorf("batonlab did not shut down cleanly: %v", cmd.ProcessState)
			}
		}
	})
	_, transport := lab.Client(filepath.Join(root, "lab.sock"))
	defer transport.CloseIdleConnections()
	poll(t, 10*time.Second, func() (bool, error) { return health(t.Context(), transport) })
	return cmd
}

func poll(t *testing.T, budget time.Duration, done func() (bool, error)) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), budget)
	defer cancel()
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()
	for {
		ok, err := done()
		if err != nil {
			t.Fatal(err)
		}
		if ok {
			return
		}
		select {
		case <-ctx.Done():
			t.Fatalf("condition not reached within %s", budget)
		case <-ticker.C:
		}
	}
}

// batonctl runs one batonctl command against the lab under root and decodes its JSON output.
func batonctl(t *testing.T, root, daemonDir string, args ...string) (map[string]any, error) {
	t.Helper()
	client, transport := lab.Client(filepath.Join(root, "lab.sock"))
	defer transport.CloseIdleConnections()
	var out bytes.Buffer
	app := cli{rpc: client, bin: daemonDir, out: &out}
	if err := app.dispatch(t.Context(), args[0], args[1:]); err != nil {
		return nil, err
	}
	var value map[string]any
	if err := json.Unmarshal(out.Bytes(), &value); err != nil {
		var list []any
		if listErr := json.Unmarshal(out.Bytes(), &list); listErr != nil {
			t.Fatalf("decode batonctl %v output %q: %v", args, out.String(), err)
		}
		return map[string]any{"list": list}, nil
	}
	return value, nil
}

func mustBatonctl(t *testing.T, root, daemonDir string, args ...string) map[string]any {
	t.Helper()
	value, err := batonctl(t, root, daemonDir, args...)
	if err != nil {
		t.Fatalf("batonctl %v: %v", args, err)
	}
	return value
}

func endpointFields(t *testing.T, instance map[string]any) map[string]any {
	t.Helper()
	value, ok := instance["endpoint"].(map[string]any)
	if !ok {
		t.Fatalf("instance has no endpoint: %v", instance)
	}
	return value
}

func field(t *testing.T, value map[string]any, key string) string {
	t.Helper()
	text, ok := value[key].(string)
	if !ok {
		t.Fatalf("output has no %s: %v", key, value)
	}
	return text
}

func exists(t *testing.T, path string) bool {
	t.Helper()
	_, err := os.Stat(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	return err == nil
}

func testParallelInstances(t *testing.T, bin tools) {
	t.Helper()
	root := labRoot(t)
	spawnLab(t, bin.lab, root)
	userHome := filepath.Join(root, "user home")
	first := mustBatonctl(t, root, bin.dev, "up")
	second := mustBatonctl(t, root, bin.dev, "up", "--home", userHome)
	firstID, secondID := field(t, first, "id"), field(t, second, "id")
	checkEndpointFile(t, first)
	checkEndpointFile(t, second)
	if first["home"] == second["home"] || endpointFields(t, first)["port"] == endpointFields(t, second)["port"] {
		t.Fatalf("instances share a home or port: %v %v", first, second)
	}
	for _, value := range []map[string]any{first, second} {
		call := mustBatonctl(t, root, bin.dev, "call", field(t, value, "id"), "GetInfo")
		result := mapField(t, call, "result")
		info := mapField(t, mapField(t, result, "data"), "info")
		if result["code"] != float64(0) || result["msg"] != "ok" || result["trace_id"] != call["trace_id"] || info["pid"] != strconv.Itoa(daemonPID(t, value)) {
			t.Fatalf("instance %s returned an unexpected response: %v", value["id"], call)
		}
		_, callErr := batonctl(t, root, bin.dev, "call", field(t, value, "id"), "NoSuchMethod")
		if remote, ok := errors.AsType[*daemonapi.CallError](callErr); !ok || remote.Code != 100005 || remote.TraceID != "" {
			t.Fatalf("unexpected missing method error: %v", callErr)
		}
		files := mustBatonctl(t, root, bin.dev, "evidence", field(t, value, "id"), "ls")
		if !strings.Contains(stringify(t, files), lab.CallEvidence) {
			t.Fatalf("call evidence missing: %v", files)
		}
		recorded := mustBatonctl(t, root, bin.dev, "evidence", field(t, value, "id"), "cat", lab.CallEvidence)
		data, err := base64.StdEncoding.DecodeString(field(t, recorded, "data"))
		if err != nil || !bytes.Contains(data, []byte(`"method":"GetInfo"`)) || !bytes.Contains(data, []byte(field(t, call, "trace_id"))) ||
			!bytes.Contains(data, []byte(`"error":{"code":100005,"msg":`)) ||
			bytes.Contains(data, []byte(field(t, endpointFields(t, value), "token"))) {
			t.Fatalf("call evidence must record the call without credentials: %s %v", data, err)
		}
	}
	stopped := mustBatonctl(t, root, bin.dev, "down", firstID)
	if stopped["status"] != "exited" || exists(t, field(t, first, "home")) {
		t.Fatalf("a clean down must reclaim the lab-owned home: %v", stopped)
	}
	if _, err := batonctl(t, root, bin.dev, "call", secondID, "GetInfo"); err != nil {
		t.Fatalf("stopping one instance disturbed the other: %v", err)
	}
	mustBatonctl(t, root, bin.dev, "down", secondID)
	if !exists(t, userHome) {
		t.Fatal("a caller-supplied home must never be deleted")
	}
}

func checkEndpointFile(t *testing.T, instance map[string]any) {
	t.Helper()
	root, err := os.OpenRoot(field(t, instance, "home"))
	if err != nil {
		t.Fatal(err)
	}
	data, readErr := root.ReadFile(filepath.Join("run", daemonapi.EndpointFilename))
	if err := errors.Join(readErr, root.Close()); err != nil {
		t.Fatal(err)
	}
	parsed, err := daemonapi.ParseEndpoint(data)
	if err != nil {
		t.Fatal(err)
	}
	fields := endpointFields(t, instance)
	if parsed.InstanceID != instance["id"] || parsed.BaseURL != fields["base_url"] ||
		parsed.LeaseExpiresAt == nil || fields["lease_expires_at"] != instance["lease_expires_at"] {
		t.Fatalf("endpoint identity, base URL, or lease does not match instance %s", parsed.InstanceID)
	}
	for key := range fields {
		if key != strings.ToLower(key) {
			t.Fatalf("unexpected endpoint key %s", key)
		}
	}
}

func TestStatusRejectsOldEndpointSchema(t *testing.T) {
	t.Parallel()
	if _, err := describeInstance(&labv1.Instance{EndpointJson: []byte(`{"schema":1}`)}); err == nil {
		t.Fatal("status accepted a legacy endpoint")
	}
}

func mapField(t *testing.T, object map[string]any, key string) map[string]any {
	t.Helper()
	value, ok := object[key].(map[string]any)
	if !ok {
		t.Fatalf("missing object %s in %v", key, object)
	}
	return value
}

func daemonPID(t *testing.T, instance map[string]any) int {
	t.Helper()
	pid, ok := endpointFields(t, instance)["daemon_pid"].(float64)
	if !ok {
		t.Fatalf("instance has no daemon PID: %v", instance)
	}
	return int(pid)
}

func stringify(t *testing.T, value any) string {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func testLabCrash(t *testing.T, bin tools) {
	t.Helper()
	root := labRoot(t)
	first := spawnLab(t, bin.lab, root)
	devHome := filepath.Join(root, "dev home")
	if _, err := batonctl(t, root, bin.dev, "up", "--id", lab.PersistentID, "--home", devHome, "--lease", "1h"); !isUsage(err) {
		t.Fatalf("a lease on the persistent instance must be a usage error: %v", err)
	}
	instances := []map[string]any{
		mustBatonctl(t, root, bin.dev, "up", "--id", lab.PersistentID, "--home", devHome),
		mustBatonctl(t, root, bin.dev, "up"),
	}
	if err := first.Process.Kill(); err != nil {
		t.Fatal(err)
	}
	if err := first.Wait(); err == nil {
		t.Fatal("killed batonlab reported a clean exit")
	}
	for _, value := range instances {
		pid := daemonPID(t, value)
		poll(t, handshake.ExitBudget, func() (bool, error) {
			return errors.Is(syscall.Kill(pid, 0), syscall.ESRCH), nil
		})
	}
	spawnLab(t, bin.lab, root)
	for _, value := range instances {
		status := mustBatonctl(t, root, bin.dev, "status", field(t, value, "id"))
		if status["status"] != "failed" || status["fatal_reason"] != "lab_interrupted" || !exists(t, field(t, value, "home")) {
			t.Fatalf("interrupted instance must be marked abnormal and retained: %v", status)
		}
	}
	restarted := mustBatonctl(t, root, bin.dev, "up", "--id", lab.PersistentID, "--home", devHome)
	if restarted["status"] != "running" {
		t.Fatalf("an interrupted dev instance must be startable again: %v", restarted)
	}
	_, err := batonctl(t, root, bin.dev, "up", "--id", lab.PersistentID, "--home", devHome)
	if connect.CodeOf(err) != connect.CodeAlreadyExists {
		t.Fatalf("a running dev instance must not be replaced: %v", err)
	}
	mustBatonctl(t, root, bin.dev, "down", lab.PersistentID)
	if !exists(t, devHome) {
		t.Fatal("the persistent home must never be deleted")
	}
}

func isUsage(err error) bool {
	_, ok := errors.AsType[*usageError](err)
	return ok
}

func testLeaseExpiry(t *testing.T, bin tools) {
	t.Helper()
	root := labRoot(t)
	spawnLab(t, bin.lab, root)
	value := mustBatonctl(t, root, bin.dev, "up", "--lease", "1s")
	id := field(t, value, "id")
	var status map[string]any
	poll(t, handshake.ExitBudget+5*time.Second, func() (bool, error) {
		status = mustBatonctl(t, root, bin.dev, "status", id)
		return status["status"] == "expired", nil
	})
	home := field(t, value, "home")
	if !exists(t, home) || exists(t, filepath.Join(home, "run", "endpoint.json")) {
		t.Fatalf("an expired instance keeps its evidence without credentials: %v", status)
	}
}

func testReleaseMethods(t *testing.T, bin tools) {
	t.Helper()
	root := labRoot(t)
	spawnLab(t, bin.lab, root)
	value := mustBatonctl(t, root, bin.release, "up")
	id := field(t, value, "id")
	_, err := batonctl(t, root, bin.release, "methods", id)
	if err == nil || !strings.Contains(err.Error(), "requires a dev build") {
		t.Fatalf("methods on a release build must fail clearly: %v", err)
	}
	mustBatonctl(t, root, bin.release, "down", id)
}
