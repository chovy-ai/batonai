package server

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// Authorization headers must not reach the logs whether authentication succeeds or fails.
func TestLogsOmitToken(t *testing.T) {
	t.Parallel()
	const token = "daemon-token-for-log-test"
	const procedure = "/fixture.Daemon/Check"
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Resolve(flags, token, "tls", nil)
	if err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	route := func(opts ...connect.HandlerOption) (string, http.Handler) {
		return procedure, connect.NewUnaryHandler(procedure, func(context.Context, *connect.Request[emptypb.Empty]) (*connect.Response[emptypb.Empty], error) {
			return connect.NewResponse(&emptypb.Empty{}), nil
		}, opts...)
	}
	logger := slog.New(trace.WithContext(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})))
	handler := New(cfg, &Routes{Connect: []Route{route}, Stream: http.NotFoundHandler()}, clock.System{}, idgen.UUIDv7{}, trace.New(), logger)
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	for _, tc := range []struct {
		header string
		want   int
	}{
		{"Bearer " + token, http.StatusOK},
		{"Bearer " + token + "-wrong", http.StatusUnauthorized},
	} {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, server.URL+procedure, strings.NewReader("{}"))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", tc.header)
		res, err := server.Client().Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if err := res.Body.Close(); err != nil {
			t.Fatal(err)
		}
		if res.StatusCode != tc.want {
			t.Fatalf("status %d, want %d", res.StatusCode, tc.want)
		}
	}
	if text := logs.String(); !strings.Contains(text, procedure) || strings.Contains(text, token) {
		t.Fatalf("logs missing request or containing token: %q", text)
	}
}
