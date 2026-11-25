// Package reply writes daemon envelopes and records the original error for the request's access log.
package reply

import (
	"context"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/errmap"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
)

type resultKey struct{}

// Result receives the outcome of the request's call to Of, on the handler goroutine.
type Result struct {
	Err   error
	Coded *errs.Error

	redact func(string) string
}

// Track binds an access-log result and message redactor to one request.
func Track(ctx context.Context, redact func(string) string) (context.Context, *Result) {
	result := &Result{redact: redact}
	return context.WithValue(ctx, resultKey{}, result), result
}

// Of finishes the unary response. Business failures use a normal Connect response.
func Of[T any, PT interface {
	*T
	proto.Message
}](ctx context.Context, message PT, err error) *connect.Response[T] {
	if err == nil {
		envelope.Fill(message, 0, "ok", trace.ID(ctx))
	} else {
		coded := errmap.Classify(err)
		msg := err.Error()
		if result, ok := ctx.Value(resultKey{}).(*Result); ok {
			result.Err, result.Coded = err, coded
			msg = result.redact(msg)
		}
		envelope.Fill(message, coded.Code(), msg, trace.ID(ctx))
	}
	return connect.NewResponse((*T)(message))
}
