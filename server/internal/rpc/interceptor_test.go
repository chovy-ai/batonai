package rpc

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

	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
	serverv1 "github.com/chovy-ai/batonai/shared/gen/batonai/server/v1"
)

func TestServerEnvelope(t *testing.T) {
	t.Parallel()
	const detail = "private operation context"
	const parent = "4bf92f3577b34da6a3ce929d0e0e4736"
	for _, tc := range []struct {
		name, msg string
		code      float64
		err       error
		protocol  bool
	}{
		{name: "success", msg: "ok"},
		{name: "coded failure", msg: "invalid argument", code: 100002, err: fmt.Errorf("%s: %w", detail, errs.ErrInvalidArgument)},
		{name: "internal failure", msg: "internal error", code: 100001, err: errors.New(detail)},
		{name: "handler error", msg: "internal error", err: errors.New(detail), protocol: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			const procedure = "/fixture.Server/GetInfo"
			var logs bytes.Buffer
			logger := slog.New(slog.NewJSONHandler(&logs, nil))
			handler := connect.NewUnaryHandler(procedure, func(ctx context.Context, _ *connect.Request[serverv1.GetInfoRequest]) (*connect.Response[serverv1.GetInfoResponse], error) {
				if tc.protocol {
					return nil, tc.err
				}
				return reply(ctx, &serverv1.GetInfoResponse{Data: &serverv1.GetInfoData{Info: &serverv1.ServerInfo{Version: "test"}}}, tc.err), nil
			}, Options(logger))
			req := httptest.NewRequestWithContext(t.Context(), http.MethodPost, procedure, strings.NewReader("{}"))
			req.Header.Set("Content-Type", "application/json")
			if tc.err != nil {
				req.Header.Set("Traceparent", "00-"+parent+"-00f067aa0ba902b7-01")
			}
			res := httptest.NewRecorder()
			handler.ServeHTTP(res, req)
			traceID := res.Header().Get(envelope.TraceHeader)
			if len(traceID) != 32 || (tc.err != nil && (traceID != parent || !strings.Contains(logs.String(), detail))) ||
				!strings.Contains(logs.String(), traceID) || strings.Contains(res.Body.String(), detail) {
				t.Fatalf("unexpected trace %q, body %s or log %s", traceID, res.Body, &logs)
			}
			assertServerResponse(t, res, traceID, tc.msg, tc.code, tc.protocol)
		})
	}
}

func assertServerResponse(t *testing.T, res *httptest.ResponseRecorder, traceID, message string, code float64, protocol bool) {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if protocol {
		if res.Code != http.StatusInternalServerError || len(body) != 2 || body["message"] != message {
			t.Fatalf("HTTP %d: %v", res.Code, body)
		}
		return
	}
	if res.Code != http.StatusOK || len(body) != 4 || body["code"] != code || body["msg"] != message ||
		body["trace_id"] != traceID || (body["data"] == nil) != (code != 0) {
		t.Fatalf("HTTP %d: %v", res.Code, body)
	}
}
