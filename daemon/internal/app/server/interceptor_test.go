package server

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"
	"google.golang.org/protobuf/types/known/structpb"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
)

func TestConnectTraceErrorsAndPanic(t *testing.T) {
	t.Parallel()
	const secret = "request-credential-for-test"
	const procedure = "/fixture.Daemon/Check"
	const traceID = "4bf92f3577b34da6a3ce929d0e0e4736"
	for _, tc := range []struct {
		name   string
		want   connect.Code
		handle func(context.Context, *connect.Request[emptypb.Empty]) (*connect.Response[emptypb.Empty], error)
	}{
		{"success", 0, func(context.Context, *connect.Request[emptypb.Empty]) (*connect.Response[emptypb.Empty], error) {
			return connect.NewResponse(&emptypb.Empty{}), nil
		}},
		{"not found", connect.CodeNotFound, func(context.Context, *connect.Request[emptypb.Empty]) (*connect.Response[emptypb.Empty], error) {
			return nil, fmt.Errorf("read demo record with %s: row missing: %w", secret, example.ErrNotFound)
		}},
		{"panic", connect.CodeInternal, func(context.Context, *connect.Request[emptypb.Empty]) (*connect.Response[emptypb.Empty], error) {
			panic("unexpected")
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			var logs bytes.Buffer
			log := slog.New(trace.WithContext(slog.NewJSONHandler(&logs, nil)))
			access := accessLog{
				clock: clock.System{}, ids: idgen.UUIDv7{}, tracer: trace.New(), logger: log, token: secret,
			}
			handler := connect.NewUnaryHandler(procedure, tc.handle, connect.WithInterceptors(connect.UnaryInterceptorFunc(access.wrap)))
			server := httptest.NewServer(handler)
			t.Cleanup(server.Close)
			client := connect.NewClient[emptypb.Empty, emptypb.Empty](server.Client(), server.URL+procedure)
			req := connect.NewRequest(&emptypb.Empty{})
			req.Header().Set("Traceparent", "00-"+traceID+"-00f067aa0ba902b7-01")
			res, err := client.CallUnary(t.Context(), req)
			assertResponseTrace(t, res, err, tc.want, traceID)
			if tc.want == connect.CodeNotFound {
				assertErrorDetails(t, err, traceID, secret)
			}
			if tc.name == "panic" && !strings.Contains(err.Error(), "unexpected") {
				t.Fatalf("panic value missing from error: %v", err)
			}
			if text := logs.String(); strings.Count(text, "\n") != 1 || !strings.Contains(text, traceID) ||
				!strings.Contains(text, procedure) || strings.Contains(text, secret) || !strings.Contains(text, "request_id") {
				t.Fatalf("unexpected access log: %q", text)
			}
			if tc.want == 0 {
				assertFreshTrace(t, client, traceID)
			}
		})
	}
}

func assertResponseTrace(t *testing.T, response *connect.Response[emptypb.Empty], err error, code connect.Code, id string) {
	t.Helper()
	if code == 0 {
		if err != nil || response.Header().Get(trace.Header) != id {
			t.Fatalf("response with expected trace %s: %v", id, err)
		}
		return
	}
	typed, ok := errors.AsType[*connect.Error](err)
	if !ok || typed.Code() != code || typed.Meta().Get(trace.Header) != id {
		t.Fatalf("response with expected code %s and trace %s: %v", code, id, err)
	}
}

func assertErrorDetails(t *testing.T, err error, id, secret string) {
	t.Helper()
	typed, ok := errors.AsType[*connect.Error](err)
	if !ok || len(typed.Details()) != 1 || !strings.Contains(typed.Message(), "row missing") ||
		strings.Contains(typed.Message(), secret) {
		t.Fatalf("error chain or details missing: %v", err)
	}
	value, detailErr := typed.Details()[0].Value()
	detail, ok := value.(*structpb.Struct)
	if detailErr != nil || !ok || detail.GetFields()["reason"].GetStringValue() != "example_not_found" ||
		detail.GetFields()["trace_id"].GetStringValue() != id {
		t.Fatalf("unexpected details: %v, %v", value, detailErr)
	}
}

func assertFreshTrace(t *testing.T, client *connect.Client[emptypb.Empty, emptypb.Empty], parent string) {
	t.Helper()
	res, err := client.CallUnary(t.Context(), connect.NewRequest(&emptypb.Empty{}))
	if err != nil {
		t.Fatal(err)
	}
	if values := http.Header(res.Header()).Values(trace.Header); len(values) != 1 || len(values[0]) != 32 || values[0] == parent {
		t.Fatalf("unexpected generated trace: %v", values)
	}
}
