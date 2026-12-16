package httpserverimpl

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"os"
	"syscall"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
)

// fdConfig supplies only the listen settings the server reads.
type fdConfig struct {
	config.Values
	fd int
}

func (c fdConfig) ListenAddress() string { return "" }
func (c fdConfig) ListenFD() int         { return c.fd }

// socketPair returns a connected pair: the server's descriptor number and the parent's end.
func socketPair(t *testing.T) (int, net.Conn) {
	t.Helper()
	fds, err := syscall.Socketpair(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err != nil {
		t.Fatal(err)
	}
	parent := os.NewFile(uintptr(fds[0]), "parent")
	conn, err := net.FileConn(parent)
	if closeErr := parent.Close(); closeErr != nil {
		t.Fatal(closeErr)
	}
	if err != nil {
		t.Fatal(err)
	}
	return fds[1], conn
}

// TestInheritedConnection serves plain HTTP/2 on one end of a socket pair and stops serving when
// the parent closes its end.
func TestInheritedConnection(t *testing.T) {
	t.Parallel()
	fd, parent := socketPair(t)

	server := New(fdConfig{fd: fd}, slog.New(slog.DiscardHandler))
	server.SetHandler(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.ProtoMajor != 2 {
			http.Error(w, r.Proto, http.StatusHTTPVersionNotSupported)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	ctx := t.Context()
	if err := server.Starting(ctx); err != nil {
		t.Fatalf("Starting: %v", err)
	}
	done := make(chan error, 1)
	go func() { done <- server.Running(ctx) }()
	if fingerprint, _ := server.Certificate(); fingerprint != "" {
		t.Fatalf("inherited connection must not report a certificate, got %q", fingerprint)
	}

	protocols := new(http.Protocols)
	protocols.SetUnencryptedHTTP2(true)
	transport := &http.Transport{
		Protocols:   protocols,
		DialContext: func(context.Context, string, string) (net.Conn, error) { return parent, nil },
	}
	client, err := transport.NewClientConn(ctx, "http", "executor:0")
	if err != nil {
		t.Fatal(err)
	}
	for range 3 { // several requests share the single connection
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://executor/", nil)
		if err != nil {
			t.Fatal(err)
		}
		res, err := client.RoundTrip(req)
		if err != nil {
			t.Fatalf("request over inherited connection: %v", err)
		}
		if err := res.Body.Close(); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != http.StatusNoContent {
			t.Fatalf("status %d, want 204", res.StatusCode)
		}
	}

	if err := client.Close(); err != nil {
		t.Fatal(err)
	}
	if err := <-done; !errors.Is(err, net.ErrClosed) {
		t.Fatalf("Running after the parent closed = %v, want net.ErrClosed", err)
	}
	if err := server.Stopping(context.WithoutCancel(ctx), nil); err != nil {
		t.Fatalf("Stopping: %v", err)
	}
}
