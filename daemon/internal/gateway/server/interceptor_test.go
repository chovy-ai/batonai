package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect"

	example "github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/envelope"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

const (
	fixtureProcedure = "/fixture.Daemon/Check"
	fixtureToken     = "request-credential-for-test"
	fixtureTrace     = "4bf92f3577b34da6a3ce929d0e0e4736"
)

func TestConnectBusinessResponse(t *testing.T) {
	t.Parallel()
	coded := fmt.Errorf("read demo record with %s: %w", fixtureToken, example.ErrNotFound.With("id", "fixture", "secret", fixtureToken))
	for _, tc := range []struct {
		name, level, reason string
		err                 error
		code                float64
	}{
		{name: "success", level: "INFO"},
		{name: "coded failure", level: "WARN", reason: "example_not_found", err: coded, code: 299001},
		{name: "unexpected failure", level: "ERROR", reason: "internal", err: errors.New("failed to read"), code: 100001},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			w, log := runConnect(t, func(ctx context.Context, _ *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
				return reply.Of(ctx, &daemonv1.GetInfoResponse{Data: &daemonv1.GetInfoData{Info: &daemonv1.DaemonInfo{Version: "test"}}}, tc.err), nil
			})
			assertBusinessResponse(t, w, log, tc.code, tc.level, tc.reason)
		})
	}
}

func assertBusinessResponse(t *testing.T, w *httptest.ResponseRecorder, log map[string]any, code float64, level, reason string) {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || w.Code != http.StatusOK || len(body) != 4 ||
		body["code"] != code || body["trace_id"] != w.Header().Get(trace.Header) || log["level"] != level || log["code"] != code {
		t.Fatalf("HTTP %d body %s log %v (decode %v)", w.Code, w.Body, log, err)
	}
	data, present := body["data"]
	if code == 0 {
		if body["msg"] != "ok" || !present || data == nil {
			t.Fatalf("missing successful result: %v", body)
		}
	} else if !present || data != nil || log["reason"] != reason || body["msg"] != log["error"] {
		t.Fatalf("business failure with mismatched response or log: %v %v", body, log)
	}
	if code == 299001 {
		if log["source"] != "daemon/internal/modules/example/contract" || log["at"] == "" || log["id"] != "fixture" ||
			log["secret"] != "[redacted]" || !strings.Contains(w.Body.String(), "[redacted]") {
			t.Fatalf("missing coded error fields or redaction: %v", log)
		}
	}
}

func TestConnectProtocolFailure(t *testing.T) {
	t.Parallel()
	for _, panics := range []bool{false, true} {
		w, log := runConnect(t, func(context.Context, *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
			if panics {
				panic(fixtureToken)
			}
			return nil, fmt.Errorf("unhandled %s: %w", fixtureToken, example.ErrNotFound)
		})
		var body map[string]any
		if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || w.Code != http.StatusInternalServerError ||
			body["code"] != "internal" || len(body) != 2 || !strings.Contains(w.Body.String(), "[redacted]") ||
			log["level"] != "ERROR" || log["code"] != float64(100001) || (log["stack"] != nil) != panics {
			t.Fatalf("HTTP %d body %s log %v (decode %v)", w.Code, w.Body, log, err)
		}
	}
}

func runConnect(t *testing.T, handle func(context.Context, *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error)) (*httptest.ResponseRecorder, map[string]any) {
	t.Helper()
	var logs bytes.Buffer
	access := accessLog{
		clock: clock.System{}, ids: idgen.UUIDv7{}, tracer: trace.New(),
		logger: slog.New(trace.WithContext(slog.NewJSONHandler(&logs, nil))), token: fixtureToken,
	}
	handler := connect.NewUnaryHandler(fixtureProcedure, handle, envelope.JSONCodec(), connect.WithInterceptors(connect.UnaryInterceptorFunc(access.wrap)))
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, fixtureProcedure, strings.NewReader("{}"))
	req.Header.Set("Content-Type", "application/json; charset=utf-8")
	req.Header.Set("Traceparent", "00-"+fixtureTrace+"-00f067aa0ba902b7-01")
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	var log map[string]any
	if err := json.Unmarshal(logs.Bytes(), &log); err != nil || log["trace_id"] != fixtureTrace || log["method"] != fixtureProcedure ||
		log["request_id"] == "" || w.Header().Get(trace.Header) != fixtureTrace ||
		strings.Contains(logs.String(), fixtureToken) || strings.Contains(w.Body.String(), fixtureToken) {
		t.Fatalf("unexpected trace, log or response: %s %s (%v)", logs.String(), w.Body, err)
	}
	return w, log
}

func TestConnectQuietProcedureLogsAtDebugOnSuccess(t *testing.T) {
	t.Parallel()
	const proc = "/batonai.executor.v1.ExecutorService/GetStatus"
	var logs bytes.Buffer
	access := accessLog{
		clock: clock.System{}, ids: idgen.UUIDv7{}, tracer: trace.New(),
		logger: slog.New(trace.WithContext(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelInfo}))),
	}
	handler := connect.NewUnaryHandler(proc, func(ctx context.Context, _ *connect.Request[daemonv1.GetInfoRequest]) (*connect.Response[daemonv1.GetInfoResponse], error) {
		return reply.Of(ctx, &daemonv1.GetInfoResponse{Data: &daemonv1.GetInfoData{Info: &daemonv1.DaemonInfo{Version: "test"}}}, nil), nil
	}, envelope.JSONCodec(), connect.WithInterceptors(connect.UnaryInterceptorFunc(access.wrap)))
	req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, proc, strings.NewReader("{}"))
	req.Header.Set("Content-Type", "application/json; charset=utf-8")
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	if w.Code != http.StatusOK || logs.Len() != 0 {
		t.Fatalf("expected HTTP 200 with no INFO log for quiet procedure, got HTTP %d logs=%q", w.Code, logs.String())
	}
}
