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
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

func TestDaemonLifecycle(t *testing.T) {
	binary := filepath.Join(t.TempDir(), "daemon")
	build := exec.Command("go", "build", "-o", binary, ".")
	if output, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build: %v: %s", err, output)
	}
	t.Run("invalid config exits with code 2", func(t *testing.T) {
		for _, args := range [][]string{{}, {"--listen", "0.0.0.0:9000"}} {
			cmd := exec.Command(binary, args...)
			cmd.Env = []string{"PATH=" + os.Getenv("PATH")}
			err := cmd.Run()
			var exit *exec.ExitError
			if !errors.As(err, &exit) || exit.ExitCode() != 2 {
				t.Fatalf("exit: %v", err)
			}
		}
	})
	t.Run("handshake RPC and stdin EOF", func(t *testing.T) {
		cmd := exec.Command(binary, "--tls-dir", t.TempDir(), "--allowed-origin", "app://batonai")
		cmd.Env = append(os.Environ(), "BATONAI_DAEMON_TOKEN=lifecycle-test-token")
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
		t.Cleanup(func() { _ = cmd.Process.Kill() })
		ready := make(chan []byte, 1)
		go func() { line, _ := bufio.NewReader(stdout).ReadBytes('\n'); ready <- line }()
		var line []byte
		select {
		case line = <-ready:
		case <-time.After(5 * time.Second):
			t.Fatal("ready timeout")
		}
		var handshake struct {
			Event      string `json:"event"`
			Port       int    `json:"port"`
			Version    string `json:"version"`
			PID        int    `json:"pid"`
			CertSHA256 string `json:"certSha256"`
			CertPEM    string `json:"certPem"`
		}
		if err := json.Unmarshal(line, &handshake); err != nil {
			t.Fatal(err)
		}
		if handshake.Event != "ready" || handshake.Port == 0 || handshake.PID != cmd.Process.Pid || handshake.Version == "" {
			t.Fatalf("bad handshake: %s", line)
		}
		root := x509.NewCertPool()
		if !root.AppendCertsFromPEM([]byte(handshake.CertPEM)) {
			t.Fatal("missing public certificate")
		}
		block, _ := pem.Decode([]byte(handshake.CertPEM))
		digest := sha256.Sum256(block.Bytes)
		if handshake.CertSHA256 != "sha256/"+base64.StdEncoding.EncodeToString(digest[:]) {
			t.Fatal("TLS fingerprint mismatch")
		}
		transport := &http.Transport{ForceAttemptHTTP2: true, TLSClientConfig: &tls.Config{RootCAs: root, MinVersion: tls.VersionTLS12}}
		t.Cleanup(transport.CloseIdleConnections)
		client := &http.Client{Timeout: time.Second, Transport: transport}
		address := "https://127.0.0.1:" + jsonNumber(handshake.Port) + "/batonai.daemon.v1.DaemonService/GetInfo"
		for _, token := range []string{"", "Bearer lifecycle-test-token"} {
			request, err := http.NewRequest(http.MethodPost, address, bytes.NewBufferString("{}"))
			if err != nil {
				t.Fatal(err)
			}
			request.Header.Set("Content-Type", "application/json")
			request.Header.Set("Authorization", token)
			response, err := client.Do(request)
			if err != nil {
				t.Fatal(err)
			}
			body, _ := io.ReadAll(response.Body)
			_ = response.Body.Close()
			want := 401
			if token != "" {
				want = 200
			}
			if response.StatusCode != want {
				t.Fatalf("RPC status %d: %s", response.StatusCode, body)
			}
			if response.ProtoMajor != 2 {
				t.Fatalf("Connect used %s", response.Proto)
			}
			if want == 200 {
				var info map[string]any
				if err := json.Unmarshal(body, &info); err != nil || info["version"] != handshake.Version || info["pid"] != jsonNumber(handshake.PID) {
					t.Fatalf("RPC body: %s, error %v", body, err)
				}
			}
		}
		renderer := testStream(t, client, transport.TLSClientConfig, handshake.Port)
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
	})
}

func testStream(t *testing.T, client *http.Client, tlsConfig *tls.Config, port int) *websocket.Conn {
	t.Helper()
	tlsConfig = tlsConfig.Clone()
	tlsConfig.NextProtos = []string{"http/1.1"}
	suffix := "127.0.0.1:" + jsonNumber(port)
	request, err := http.NewRequest(http.MethodPost, "https://"+suffix+"/batonai.daemon.v1.DaemonService/IssueStreamTicket", bytes.NewBufferString("{}"))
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
	_ = response.Body.Close()
	if err != nil || response.StatusCode != 200 || ticket.Ticket == "" {
		t.Fatalf("ticket request: HTTP %d, %v", response.StatusCode, err)
	}
	jsonDialer := websocket.Dialer{TLSClientConfig: tlsConfig, Subprotocols: []string{"batonai.v1.json"}, HandshakeTimeout: time.Second}
	endpoint := "wss://" + suffix + "/stream"
	withTicket := endpoint + "?ticket=" + ticket.Ticket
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
		conn, resp, err := jsonDialer.Dial(test.address, test.headers)
		if conn != nil {
			_ = conn.Close()
		}
		if resp != nil {
			_ = resp.Body.Close()
		}
		if err == nil || resp == nil || resp.StatusCode != test.status {
			t.Fatalf("invalid stream handshake status: %v: %v", resp, err)
		}
	}
	origin := http.Header{"Origin": {"app://batonai"}}
	renderer := dialStream(t, &jsonDialer, withTicket, origin)
	if kind, data, err := renderer.ReadMessage(); err != nil || kind != websocket.TextMessage || !bytes.Contains(data, []byte(`"heartbeat"`)) {
		t.Fatalf("renderer heartbeat: %s, %v", data, err)
	}
	conn, resp, err := jsonDialer.Dial(withTicket, origin)
	if conn != nil {
		_ = conn.Close()
	}
	if resp != nil {
		_ = resp.Body.Close()
	}
	if err == nil || resp == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatal("previously consumed credential accepted")
	}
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
	return renderer
}

func dialStream(t *testing.T, dialer *websocket.Dialer, address string, headers http.Header) *websocket.Conn {
	t.Helper()
	conn, _, err := dialer.Dial(address, headers)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	if err := conn.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	return conn
}

func jsonNumber(value int) string { out, _ := json.Marshal(value); return string(out) }
