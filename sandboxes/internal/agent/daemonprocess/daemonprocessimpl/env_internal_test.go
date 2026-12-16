package daemonprocessimpl

import (
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/shared/handshake"
)

func TestBuildDaemonEnvDropsSandboxSecrets(t *testing.T) {
	t.Parallel()
	base := []string{
		"PATH=/usr/bin",
		"BATONAI_SANDBOX_TOKEN=secret-token",
		"BATONAI_SANDBOX_CONTROL_KEY=secret-key",
		"BATONAI_SERVER_URL=https://server",
		"HOME=/root",
		"USER=root",
	}
	env := buildDaemonEnv(base, "/data/batonai", "daemon-token", &User{Name: "node", UID: 1000, GID: 1000})
	for _, entry := range env {
		if strings.HasPrefix(entry, "BATONAI_SANDBOX_") || strings.HasPrefix(entry, "BATONAI_SERVER_URL=") {
			t.Fatalf("env leaks %q", entry)
		}
	}
	for _, want := range []string{
		"PATH=/usr/bin",
		"HOME=/data/batonai/home",
		"BATONAI_HOME=/data/batonai/daemon",
		"BATONAI_DAEMON_TOKEN=daemon-token",
		// The executor itself runs as the agent user.
		"USER=node",
		"LOGNAME=node",
	} {
		if !slices.Contains(env, want) {
			t.Fatalf("env %v missing %q", env, want)
		}
	}
	for _, unwanted := range []string{"HOME=/root", "USER=root"} {
		if slices.Contains(env, unwanted) {
			t.Fatalf("env still has %q", unwanted)
		}
	}
}

// TestChannel checks that the socket pair carries HTTP/2 from the sandbox program's end to a
// server on the executor's end, as the only connection.
func TestChannel(t *testing.T) {
	t.Parallel()
	parent, executorEnd, err := newChannel()
	if err != nil {
		t.Fatal(err)
	}
	served, err := net.FileConn(executorEnd)
	if closeErr := executorEnd.Close(); closeErr != nil {
		t.Fatal(closeErr)
	}
	if err != nil {
		t.Fatal(err)
	}
	protocols := new(http.Protocols)
	protocols.SetUnencryptedHTTP2(true)
	server := &http.Server{
		Protocols:         protocols,
		ReadHeaderTimeout: time.Second,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Proto", r.Proto)
			w.WriteHeader(http.StatusNoContent)
		}),
	}
	listener := &oneConn{conn: served, done: make(chan struct{})}
	go func() { _ = server.Serve(listener) }() //nolint:errcheck // Serve ends with the test.
	t.Cleanup(func() {
		if err := server.Close(); err != nil {
			t.Error(err)
		}
	})

	client, err := channelClient(t.Context(), parent)
	if err != nil {
		t.Fatal(err)
	}
	inst, err := buildInstance(&handshake.Ready{Version: "v1", PID: 7}, "tok", client, "v1")
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, inst.BaseURL+"/", nil)
	if err != nil {
		t.Fatal(err)
	}
	res, err := inst.HTTPClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	if res.StatusCode != http.StatusNoContent || res.Header.Get("Proto") != "HTTP/2.0" {
		t.Fatalf("status %d over %q, want 204 over HTTP/2.0", res.StatusCode, res.Header.Get("Proto"))
	}
	if _, err := buildInstance(&handshake.Ready{Version: "v2"}, "tok", client, "v1"); err == nil {
		t.Fatal("buildInstance accepted a version mismatch")
	}
	if err := client.Close(); err != nil {
		t.Fatal(err)
	}
}

// oneConn is a listener that serves a single, already connected socket.
type oneConn struct {
	conn net.Conn
	done chan struct{}
	once sync.Once
}

func (l *oneConn) Accept() (net.Conn, error) {
	if c := l.take(); c != nil {
		return c, nil
	}
	<-l.done
	return nil, net.ErrClosed
}

func (l *oneConn) Close() error {
	select {
	case <-l.done:
	default:
		close(l.done)
	}
	return nil
}

func (l *oneConn) Addr() net.Addr { return l.conn.LocalAddr() }

func (l *oneConn) take() net.Conn {
	var c net.Conn
	l.once.Do(func() { c = l.conn })
	return c
}
