package hertzsuite

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/cloudwego/hertz/pkg/common/ut"
	"github.com/cloudwego/kitex/pkg/kerrors"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/descriptorpb"

	"github.com/chovy-ai/batonai/shared/errs"
)

type reply struct {
	Code    int32           `json:"code"`
	Msg     string          `json:"msg"`
	TraceID string          `json:"trace_id"`
	Data    json.RawMessage `json:"data"`
}

func newTestServer(t *testing.T, endpoints ...Endpoint) *Server {
	t.Helper()
	s := New(Config{
		Address: "127.0.0.1:0", MaxBodyBytes: 1 << 20, RequestTimeout: time.Second,
		ExitWait: time.Second, Logger: slog.New(slog.DiscardHandler),
	})
	s.Mount(endpoints...)
	return s
}

func perform(t *testing.T, s *Server, method, url, body string) reply {
	t.Helper()
	var b *ut.Body
	if body != "" {
		b = &ut.Body{Body: strings.NewReader(body), Len: len(body)}
	}
	w := ut.PerformRequest(s.hertz.Engine, method, url, b)
	resp := w.Result()
	if resp.StatusCode() != 200 {
		t.Fatalf("%s %s: HTTP %d, want 200", method, url, resp.StatusCode())
	}
	var r reply
	if err := json.Unmarshal(resp.Body(), &r); err != nil {
		t.Fatalf("decode %s: %v", resp.Body(), err)
	}
	if len(r.TraceID) != 32 || string(resp.Header.Peek("X-Trace-Id")) != r.TraceID {
		t.Fatalf("trace_id %q does not match header %q", r.TraceID, resp.Header.Peek("X-Trace-Id"))
	}
	return r
}

// echo returns the request it received, so tests can see how it was bound.
func echo(method, path string, params []string, body bool) Endpoint {
	return Endpoint{
		Method: method, Path: path, Params: params, Body: body,
		New:  func() proto.Message { return new(descriptorpb.FieldDescriptorProto) },
		Call: func(_ context.Context, req proto.Message) (proto.Message, error) { return req, nil },
	}
}

func failing(err error) Endpoint {
	return Endpoint{
		Method: "GET", Path: "/v1/fail",
		New:  func() proto.Message { return new(descriptorpb.FieldDescriptorProto) },
		Call: func(context.Context, proto.Message) (proto.Message, error) { return nil, err },
	}
}

func TestBindsQueryAndPath(t *testing.T) {
	t.Parallel()
	s := newTestServer(t, echo("GET", "/v1/fields/:name", []string{"name"}, false))
	r := perform(t, s, "GET", "/v1/fields/id?number=7&label=LABEL_REPEATED&proto3_optional=true&name=ignored", "")
	if r.Code != 0 || r.Msg != "ok" {
		t.Fatalf("got code %d %q", r.Code, r.Msg)
	}
	var got map[string]any
	if err := json.Unmarshal(r.Data, &got); err != nil {
		t.Fatal(err)
	}
	if got["name"] != "id" || got["number"] != float64(7) || got["label"] != "LABEL_REPEATED" || got["proto3_optional"] != true {
		t.Fatalf("bound %v; want path to win over query and proto field names in data", got)
	}
}

func TestBindsBody(t *testing.T) {
	t.Parallel()
	s := newTestServer(t, echo("POST", "/v1/fields/:name", []string{"name"}, true))
	r := perform(t, s, "POST", "/v1/fields/id", `{"number": 3, "name": "body"}`)
	if r.Code != 0 || !strings.Contains(string(r.Data), `"name":"id"`) || !strings.Contains(string(r.Data), `"number":3`) {
		t.Fatalf("got %d %s", r.Code, r.Data)
	}
}

func TestRejectsMalformedRequests(t *testing.T) {
	t.Parallel()
	s := newTestServer(t, echo("GET", "/v1/fields", nil, false), echo("POST", "/v1/fields", nil, true))
	for _, tc := range []struct{ method, url, body string }{
		{"GET", "/v1/fields?unknown=1", ""},
		{"GET", "/v1/fields?number=x", ""},
		{"GET", "/v1/fields?label=NOPE", ""},
		{"GET", "/v1/fields?options=1", ""},
		{"POST", "/v1/fields", `{"unknown": 1}`},
		{"POST", "/v1/fields", `{`},
	} {
		if r := perform(t, s, tc.method, tc.url, tc.body); r.Code != errs.ErrInvalidArgument.Code() || string(r.Data) != "null" {
			t.Errorf("%s %s %s: code %d data %s, want invalid_argument and null data", tc.method, tc.url, tc.body, r.Code, r.Data)
		}
	}
}

func TestMapsErrors(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name string
		err  error
		code int32
		msg  string
	}{
		{"business error keeps code and message", kerrors.NewBizStatusError(301001, "thing missing"), 301001, "thing missing"},
		{"deadline", context.DeadlineExceeded, errs.ErrTimeout.Code(), errs.ErrTimeout.Error()},
		{"unreachable backend", kerrors.ErrGetConnection, errs.ErrUnavailable.Code(), errs.ErrUnavailable.Error()},
		{"anything else is internal", io.ErrUnexpectedEOF, errs.ErrInternal.Code(), errs.ErrInternal.Error()},
	} {
		s := newTestServer(t, failing(tc.err))
		if r := perform(t, s, "GET", "/v1/fail", ""); r.Code != tc.code || r.Msg != tc.msg || string(r.Data) != "null" {
			t.Errorf("%s: got %d %q %s", tc.name, r.Code, r.Msg, r.Data)
		}
	}
}

func TestUnknownRouteAndPanic(t *testing.T) {
	t.Parallel()
	panicking := Endpoint{
		Method: "GET", Path: "/v1/panic",
		New:  func() proto.Message { return new(descriptorpb.FieldDescriptorProto) },
		Call: func(context.Context, proto.Message) (proto.Message, error) { panic("boom") },
	}
	s := newTestServer(t, panicking)
	if r := perform(t, s, "GET", "/v1/missing", ""); r.Code != errs.ErrMethodNotFound.Code() {
		t.Errorf("unknown route: code %d", r.Code)
	}
	if r := perform(t, s, "DELETE", "/v1/panic", ""); r.Code != errs.ErrMethodNotFound.Code() {
		t.Errorf("wrong method: code %d", r.Code)
	}
	if r := perform(t, s, "GET", "/v1/panic", ""); r.Code != errs.ErrInternal.Code() {
		t.Errorf("panic: code %d", r.Code)
	}
}
