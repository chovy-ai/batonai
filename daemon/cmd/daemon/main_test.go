package main

import (
	"bytes"
	"context"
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
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/devtools/launch"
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
	// macOS scans a newly linked binary on its first execution, which can take seconds under load and
	// would otherwise count against the subtests' startup and exit budgets.
	if output, err := exec.CommandContext(t.Context(), binary, "--version").CombinedOutput(); err != nil {
		t.Fatalf("warm up daemon binary: %v: %s", err, output)
	}
	t.Run("invalid config exits with code 2", func(t *testing.T) {
		t.Parallel()
		p := startDaemon(t, binary, fixtureHome(t), "--listen", "0.0.0.0:9000")
		result := waitDaemon(t, p)
		if result.Code != 2 || result.Fatal.Reason != handshake.ConfigInvalid {
			t.Fatalf("bad invalid-config result: %+v", result)
		}
	})
	t.Run("handshake RPC and stdin EOF", func(t *testing.T) {
		t.Parallel()
		p := startDaemon(t, binary, fixtureHome(t), "--allowed-origin", "app://batonai")
		handshake := awaitDaemon(t, p)
		transport := testTransport(t, handshake.CertPEM, handshake.CertSHA256)
		client := &http.Client{Timeout: time.Second, Transport: transport}
		testRPC(t, client, handshake.Port, handshake.Version, handshake.PID)
		renderer := testStream(t, client, transport.TLSClientConfig, handshake.Port)
		testDaemonShutdown(t, p, renderer)
	})
	t.Run("SIGTERM exits cleanly", func(t *testing.T) { t.Parallel(); testSignalExit(t, binary) })
	t.Run("startup failure emits fatal", func(t *testing.T) { t.Parallel(); testFatalExit(t, binary) })
	t.Run("homes isolate and lock daemon instances", func(t *testing.T) { t.Parallel(); testHomeIsolation(t, binary) })
}

func fixtureHome(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	t.Cleanup(func() {
		if t.Failed() {
			target := filepath.Join(os.TempDir(), "baton-evidence-"+filepath.Base(filepath.Dir(dir))+"-"+filepath.Base(dir))
			if err := os.Rename(dir, target); err != nil {
				t.Error(err)
				return
			}
			t.Logf("retained daemon evidence at %s", target)
		}
	})
	return dir
}

func startDaemon(t *testing.T, binary, root string, args ...string) *launch.Process {
	t.Helper()
	args = append(args, "--log-level=info")
	p, err := launch.Start(t.Context(), launch.Options{Binary: binary, Home: root, Token: "lifecycle-test-token", Args: args})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(t.Context()), 2*time.Second)
		defer cancel()
		if err := p.Stop(ctx); err != nil {
			t.Error(err)
		}
	})
	return p
}

func awaitDaemon(t *testing.T, p *launch.Process) handshake.Ready {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	ready, err := p.Ready(ctx)
	if err != nil {
		t.Fatal(err)
	}
	return ready
}

func waitDaemon(t *testing.T, p *launch.Process) launch.Result {
	t.Helper()
	select {
	case <-p.Done():
		return p.Wait()
	case <-time.After(5 * time.Second):
		t.Fatal("daemon did not exit")
		return launch.Result{}
	}
}

func testHomeIsolation(t *testing.T, binary string) {
	t.Helper()
	first := filepath.Join(fixtureHome(t), "Baton 文件")
	second := filepath.Join(fixtureHome(t), "other")
	firstProcess := awaitDaemon(t, startDaemon(t, binary, first))
	secondProcess := awaitDaemon(t, startDaemon(t, binary, second))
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
	result := waitDaemon(t, startDaemon(t, binary, first))
	if result.Code != 2 || result.Fatal.Reason != handshake.HomeLocked {
		t.Fatalf("bad locked-home result: %+v", result)
	}
}

func testSignalExit(t *testing.T, binary string) {
	t.Helper()
	p := startDaemon(t, binary, fixtureHome(t))
	awaitDaemon(t, p)
	if err := p.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	if result := waitDaemon(t, p); result.Code != 0 || result.Err != nil {
		t.Fatalf("SIGTERM exit: %+v", result)
	}
}

func testFatalExit(t *testing.T, binary string) {
	t.Helper()
	root := fixtureHome(t)
	path := filepath.Join(root, "tls", "identity.pem")
	if err := os.MkdirAll(path, 0o700); err != nil {
		t.Fatal(err)
	}
	p := startDaemon(t, binary, root)
	result := waitDaemon(t, p)
	if result.Code != 1 || result.Fatal.Reason != handshake.TLSUnavailable || result.Fatal.ErrMsg == "" {
		t.Fatalf("missing TLS startup failure: %+v", result)
	}
}

func testDaemonShutdown(t *testing.T, p *launch.Process, renderer *websocket.Conn) {
	t.Helper()
	start := time.Now()
	if err := p.CloseInput(); err != nil {
		t.Fatal(err)
	}
	if err := renderer.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, _, err := renderer.ReadMessage(); !websocket.IsCloseError(err, websocket.CloseGoingAway) {
		t.Fatalf("daemon must close upgraded sockets at shutdown: %v", err)
	}
	if result := waitDaemon(t, p); result.Code != 0 || result.Err != nil {
		t.Fatalf("unexpected EOF shutdown result: %+v", result)
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("stdin EOF shutdown exceeded 2 seconds: %v", elapsed)
	}
}

func testClose(t *testing.T, closer io.Closer) {
	t.Helper()
	if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, syscall.EPIPE) {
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
	address := "https://127.0.0.1:" + strconv.Itoa(port) + "/batonai.daemon.v1.DaemonService/"
	const bearer = "Bearer lifecycle-test-token"
	for _, tc := range []struct {
		method, token, input string
		status               int
	}{
		{"GetInfo", "", "{}", http.StatusUnauthorized},
		{"NoSuchMethod", bearer, "{}", http.StatusNotFound},
		{"GetInfo", bearer, "{", http.StatusBadRequest},
		{"GetInfo", bearer, "{}", http.StatusOK},
	} {
		request, err := http.NewRequestWithContext(t.Context(), http.MethodPost, address+tc.method, strings.NewReader(tc.input))
		if err != nil {
			t.Fatal(err)
		}
		request.Header.Set("Content-Type", "application/json")
		request.Header.Set("Authorization", tc.token)
		response, err := client.Do(request)
		if err != nil {
			t.Fatal(err)
		}
		body, readErr := io.ReadAll(response.Body)
		if err := errors.Join(readErr, response.Body.Close()); err != nil {
			t.Fatal(err)
		}
		if response.StatusCode != tc.status || response.ProtoMajor != 2 {
			t.Fatalf("RPC used %s, status %d: %s", response.Proto, response.StatusCode, body)
		}
		traceID := response.Header.Get("X-Trace-Id")
		if tc.status != http.StatusOK {
			if traceID != "" || (tc.status == http.StatusUnauthorized && !strings.HasPrefix(response.Header.Get("Content-Type"), "text/plain")) {
				t.Fatalf("unexpected authentication or protocol response headers: %v", response.Header)
			}
			continue
		}
		var envelope struct {
			Code    *int32
			Msg     string
			TraceID string `json:"trace_id"`
			Data    struct {
				Info struct {
					Version, PID string
					StartedAt    time.Time `json:"started_at"`
				}
			}
		}
		if err := json.Unmarshal(body, &envelope); err != nil || envelope.Code == nil || *envelope.Code != 0 ||
			envelope.Msg != "ok" || len(traceID) != 32 || envelope.TraceID != traceID || envelope.Data.Info.Version != version ||
			envelope.Data.Info.PID != strconv.Itoa(pid) || envelope.Data.Info.StartedAt.IsZero() {
			t.Fatalf("RPC body: %s, error %v", body, err)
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
	var ticket struct {
		Code int32
		Data struct{ Ticket string }
	}
	err = json.NewDecoder(response.Body).Decode(&ticket)
	if err := response.Body.Close(); err != nil {
		t.Error(err)
	}
	if err != nil || response.StatusCode != http.StatusOK || response.Header.Get("Cache-Control") != "no-store" || ticket.Code != 0 || ticket.Data.Ticket == "" {
		t.Fatalf("ticket request: HTTP %d, %v", response.StatusCode, err)
	}
	jsonDialer := websocket.Dialer{TLSClientConfig: tlsConfig, Subprotocols: []string{"batonai.v1.json"}, HandshakeTimeout: time.Second}
	endpoint := "wss://" + suffix + "/stream"
	withTicket := endpoint + "?ticket=" + ticket.Data.Ticket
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
