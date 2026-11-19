package main

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/handshake"
)

func TestDaemonLifecycle(t *testing.T) {
	t.Parallel()
	binary := filepath.Join(t.TempDir(), "daemon")
	build := exec.CommandContext(t.Context(), "go", "build", "-o", binary, ".")
	if output, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build: %v: %s", err, output)
	}
	t.Run("invalid config exits with code 2", func(t *testing.T) {
		t.Parallel()
		for _, args := range [][]string{{}, {"--listen", "0.0.0.0:9000"}} {
			cmd := exec.CommandContext(t.Context(), binary, args...)
			cmd.Env = []string{"PATH=" + os.Getenv("PATH"), "BATONAI_HOME=" + t.TempDir()}
			err := cmd.Run()
			var exit *exec.ExitError
			if !errors.As(err, &exit) || exit.ExitCode() != 2 {
				t.Fatalf("exit: %v", err)
			}
		}
	})
	t.Run("handshake RPC and stdin EOF", func(t *testing.T) {
		t.Parallel()
		cmd := exec.CommandContext(t.Context(), binary, "--allowed-origin", "app://batonai")
		cmd.Env = testProcessEnv(t.TempDir())
		stdin, err := cmd.StdinPipe()
		if err != nil {
			t.Fatal(err)
		}
		stdout, err := cmd.StdoutPipe()
		if err != nil {
			t.Fatal(err)
		}
		var stderr bytes.Buffer
		cmd.Stderr = &stderr
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { testKill(t, cmd) })
		handshake := readHandshake(t, stdout, cmd.Process.Pid)
		transport := testTransport(t, handshake.CertPEM, handshake.CertSHA256)
		client := &http.Client{Timeout: time.Second, Transport: transport}
		testRPC(t, client, handshake.Port, handshake.Version, handshake.PID)
		renderer := testStream(t, client, transport.TLSClientConfig, handshake.Port)
		testDaemonShutdown(t, stdin, renderer, cmd, &stderr)
	})
	t.Run("SIGTERM exits cleanly", func(t *testing.T) { t.Parallel(); testSignalExit(t, binary) })
	t.Run("startup failure emits fatal", func(t *testing.T) { t.Parallel(); testFatalExit(t, binary) })
	t.Run("homes isolate and lock daemon instances", func(t *testing.T) { t.Parallel(); testHomeIsolation(t, binary) })
}

func testProcessEnv(root string) []string {
	return append(os.Environ(), "BATONAI_HOME="+root, "BATONAI_DAEMON_TOKEN=lifecycle-test-token")
}

func testHomeIsolation(t *testing.T, binary string) {
	t.Helper()
	first := filepath.Join(t.TempDir(), "Baton 文件")
	second := filepath.Join(t.TempDir(), "other")
	firstProcess, stopFirst := testStartAtHome(t, binary, first)
	defer stopFirst()
	secondProcess, stopSecond := testStartAtHome(t, binary, second)
	defer stopSecond()
	if firstProcess.Port == secondProcess.Port {
		t.Fatalf("instances reused listening port %d", firstProcess.Port)
	}
	if firstProcess.CertSHA256 == secondProcess.CertSHA256 {
		t.Fatal("instances reused TLS identity")
	}
	for _, root := range []string{first, second} {
		path := filepath.Join(root, "logs", "daemon.jsonl")
		if info, err := os.Stat(path); err != nil || info.Size() == 0 {
			t.Fatalf("instance log missing at %q: %v", path, err)
		}
	}
	cmd := exec.CommandContext(t.Context(), binary, "--exit-on-stdin-eof=false")
	cmd.Env = testProcessEnv(first)
	out, err := cmd.Output()
	var exit *exec.ExitError
	if !errors.As(err, &exit) || exit.ExitCode() != 2 {
		t.Fatalf("locked home exit: %v", err)
	}
	var fatal handshake.Fatal
	if err := json.Unmarshal(out, &fatal); err != nil || fatal.Reason != handshake.HomeLocked {
		t.Fatalf("locked home fatal: %s, %v", out, err)
	}
}

func testStartAtHome(t *testing.T, binary, root string) (handshake.Ready, func()) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), binary, "--exit-on-stdin-eof=false")
	cmd.Env = testProcessEnv(root)
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	return readHandshake(t, stdout, cmd.Process.Pid), func() {
		if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
			t.Error(err)
		}
		if err := cmd.Wait(); err != nil {
			t.Error(err)
		}
	}
}

func testSignalExit(t *testing.T, binary string) {
	t.Helper()
	cmd := exec.CommandContext(t.Context(), binary, "--exit-on-stdin-eof=false")
	cmd.Env = testProcessEnv(t.TempDir())
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { testKill(t, cmd) })
	readHandshake(t, stdout, cmd.Process.Pid)
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if err := cmd.Wait(); err != nil {
		t.Fatalf("SIGTERM exit %v", err)
	}
}

func testFatalExit(t *testing.T, binary string) {
	t.Helper()
	root := t.TempDir()
	path := filepath.Join(root, "tls", "identity.pem")
	if err := os.MkdirAll(path, 0o700); err != nil {
		t.Fatal(err)
	}
	cmd := exec.CommandContext(t.Context(), binary, "--exit-on-stdin-eof=false")
	cmd.Env = testProcessEnv(root)
	out, err := cmd.Output()
	var exit *exec.ExitError
	if !errors.As(err, &exit) || exit.ExitCode() != 1 {
		t.Fatalf("exit: %v", err)
	}
	var fatal handshake.Fatal
	if err := json.Unmarshal(out, &fatal); err != nil || fatal.Event != "fatal" || fatal.Reason != handshake.TLSUnavailable || fatal.ErrMsg == "" {
		t.Fatalf("fatal output: %s, %v", out, err)
	}
}

func testDaemonShutdown(t *testing.T, stdin io.Closer, renderer *websocket.Conn, cmd *exec.Cmd, stderr *bytes.Buffer) {
	t.Helper()
	start := time.Now()
	if err := stdin.Close(); err != nil {
		t.Fatal(err)
	}
	if err := renderer.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, _, err := renderer.ReadMessage(); !websocket.IsCloseError(err, websocket.CloseGoingAway) {
		t.Fatalf("daemon must close upgraded sockets at shutdown: %v", err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("exit: %v %s", err, stderr.String())
		}
	case <-time.After(2 * time.Second):
		t.Fatal("stdin EOF shutdown exceeded 2 seconds")
	}
	t.Logf("stdin EOF shutdown: %s", time.Since(start))
}

func readHandshake(t *testing.T, stdout io.Reader, pid int) handshake.Ready {
	t.Helper()
	type result struct {
		line []byte
		err  error
	}
	ready := make(chan result, 1)
	go func() { line, err := bufio.NewReader(stdout).ReadBytes('\n'); ready <- result{line, err} }()
	var line []byte
	select {
	case value := <-ready:
		if value.err != nil {
			t.Fatalf("read ready line: %v", value.err)
		}
		line = value.line
	case <-time.After(5 * time.Second):
		t.Fatal("ready timeout")
	}
	var readyMessage handshake.Ready
	if err := json.Unmarshal(line, &readyMessage); err != nil {
		t.Fatal(err)
	}
	if readyMessage.Event != "ready" || readyMessage.Port == 0 || readyMessage.PID != pid || readyMessage.Version == "" {
		t.Fatalf("bad handshake: %s", line)
	}
	return readyMessage
}

func testClose(t *testing.T, closer io.Closer) {
	t.Helper()
	if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, syscall.EPIPE) {
		t.Error(err)
	}
}

func testKill(t *testing.T, cmd *exec.Cmd) {
	t.Helper()
	if err := cmd.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		t.Error(err)
	}
}

func testTransport(t *testing.T, certPEM, fingerprint string) *http.Transport {
	t.Helper()
	root := x509.NewCertPool()
	if !root.AppendCertsFromPEM([]byte(certPEM)) {
		t.Fatal("missing public certificate")
	}
	block, _ := pem.Decode([]byte(certPEM))
	digest := sha256.Sum256(block.Bytes)
	if fingerprint != "sha256/"+base64.StdEncoding.EncodeToString(digest[:]) {
		t.Fatal("TLS fingerprint mismatch")
	}
	transport := &http.Transport{ForceAttemptHTTP2: true, TLSClientConfig: &tls.Config{RootCAs: root, MinVersion: tls.VersionTLS12}}
	t.Cleanup(transport.CloseIdleConnections)
	return transport
}

func testRPC(t *testing.T, client *http.Client, port int, version string, pid int) {
	t.Helper()
	address := "https://127.0.0.1:" + strconv.Itoa(port) + "/batonai.daemon.v1.DaemonService/GetInfo"
	for _, token := range []string{"", "Bearer lifecycle-test-token"} {
		request, err := http.NewRequestWithContext(t.Context(), http.MethodPost, address, bytes.NewBufferString("{}"))
		if err != nil {
			t.Fatal(err)
		}
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("Authorization", token)
		response, err := client.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		body, readErr := io.ReadAll(response.Body)
		if err := errors.Join(readErr, response.Body.Close()); err != nil {
			t.Fatal(err)
		}
		want := http.StatusUnauthorized
		if token != "" {
			want = http.StatusOK
		}
		if response.StatusCode != want {
			t.Fatalf("RPC status %d: %s", response.StatusCode, body)
		}
		if response.ProtoMajor != 2 {
			t.Fatalf("Connect used %s", response.Proto)
		}
		if want == http.StatusOK {
			var info map[string]any
			if err := json.Unmarshal(body, &info); err != nil || info["version"] != version || info["pid"] != strconv.Itoa(pid) {
				t.Fatalf("RPC body: %s, error %v", body, err)
			}
		}
	}
}

func testStream(t *testing.T, client *http.Client, tlsConfig *tls.Config, port int) *websocket.Conn {
	t.Helper()
	tlsConfig = tlsConfig.Clone()
	tlsConfig.NextProtos = []string{"http/1.1"}
	suffix := "127.0.0.1:" + strconv.Itoa(port)
	request, err := http.NewRequestWithContext(t.Context(), http.MethodPost, "https://"+suffix+"/batonai.daemon.v1.DaemonService/IssueStreamTicket", bytes.NewBufferString("{}"))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer lifecycle-test-token")
	request.Header.Set("Origin", "app://batonai")
	response, err := client.Do(request)
	if err != nil {
		t.Fatal(err)
	}
	var ticket struct{ Ticket string }
	err = json.NewDecoder(response.Body).Decode(&ticket)
	if err := response.Body.Close(); err != nil {
		t.Error(err)
	}
	if err != nil || response.StatusCode != http.StatusOK || ticket.Ticket == "" {
		t.Fatalf("ticket request: HTTP %d, %v", response.StatusCode, err)
	}
	jsonDialer := websocket.Dialer{TLSClientConfig: tlsConfig, Subprotocols: []string{"batonai.v1.json"}, HandshakeTimeout: time.Second}
	endpoint := "wss://" + suffix + "/stream"
	withTicket := endpoint + "?ticket=" + ticket.Ticket
	testRejectedUpgrades(t, &jsonDialer, withTicket)
	renderer := testRendererStream(t, &jsonDialer, withTicket)
	testMainStream(t, tlsConfig, endpoint)
	return renderer
}

func testRejectedUpgrades(t *testing.T, jsonDialer *websocket.Dialer, withTicket string) {
	t.Helper()
	for _, test := range []struct {
		address string
		headers http.Header
		status  int
	}{
		{withTicket, http.Header{"Origin": {"https://other.example"}}, 403},
		{withTicket, http.Header{"Origin": {"app://batonai"}, "Host": {"127.0.0.1:1"}}, 403},
		{withTicket, http.Header{}, 401},
		{withTicket, http.Header{"Authorization": {"Bearer lifecycle-test-token"}}, 401},
		{withTicket, http.Header{"Origin": {"app://batonai"}, "Authorization": {"Bearer lifecycle-test-token"}}, 401},
	} {
		conn, resp, err := jsonDialer.DialContext(t.Context(), test.address, test.headers)
		if conn != nil {
			testClose(t, conn)
		}
		if resp != nil {
			if err := resp.Body.Close(); err != nil {
				t.Error(err)
			}
		}
		if err == nil || resp == nil || resp.StatusCode != test.status {
			t.Fatalf("invalid stream handshake status: %v: %v", resp, err)
		}
	}
}

func testRendererStream(t *testing.T, jsonDialer *websocket.Dialer, withTicket string) *websocket.Conn {
	t.Helper()
	origin := http.Header{"Origin": {"app://batonai"}}
	renderer := dialStream(t, jsonDialer, withTicket, origin)
	if kind, data, err := renderer.ReadMessage(); err != nil || kind != websocket.TextMessage || !bytes.Contains(data, []byte(`"heartbeat"`)) {
		t.Fatalf("renderer heartbeat: %s, %v", data, err)
	}
	conn, resp, err := jsonDialer.DialContext(t.Context(), withTicket, origin)
	if conn != nil {
		testClose(t, conn)
	}
	if resp != nil {
		if err := resp.Body.Close(); err != nil {
			t.Error(err)
		}
	}
	if err == nil || resp == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatal("previously consumed credential accepted")
	}
	return renderer
}

func testMainStream(t *testing.T, tlsConfig *tls.Config, endpoint string) {
	t.Helper()
	protoDialer := websocket.Dialer{TLSClientConfig: tlsConfig, Subprotocols: []string{"batonai.v1.proto"}, HandshakeTimeout: time.Second}
	auth := http.Header{"Authorization": {"Bearer lifecycle-test-token"}}
	main := dialStream(t, &protoDialer, endpoint, auth)
	kind, data, err := main.ReadMessage()
	frame := &daemonv1.ServerFrame{}
	if err != nil || kind != websocket.BinaryMessage || proto.Unmarshal(data, frame) != nil || frame.GetHeartbeat() == nil {
		t.Fatalf("main heartbeat: %v, %v", frame, err)
	}
	_ = dialStream(t, &protoDialer, endpoint, auth)
	if _, _, err := main.ReadMessage(); !websocket.IsCloseError(err, 4000) {
		t.Fatalf("old main connection was not replaced: %v", err)
	}
}

func dialStream(t *testing.T, dialer *websocket.Dialer, address string, headers http.Header) *websocket.Conn {
	t.Helper()
	conn, response, err := dialer.DialContext(t.Context(), address, headers)
	if response != nil {
		if err := response.Body.Close(); err != nil {
			t.Error(err)
		}
	}
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { testClose(t, conn) })
	if err := conn.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	return conn
}
