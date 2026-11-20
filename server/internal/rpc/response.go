package rpc

import (
	"context"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
)

type requestKey struct{}

type requestResult struct {
	traceID string
	err     error
	coded   *errs.Error
}

func reply[T any, PT interface {
	*T
	proto.Message
}](ctx context.Context, message PT, err error) *connect.Response[T] {
	result, ok := ctx.Value(requestKey{}).(*requestResult)
	if !ok {
		result = &requestResult{}
	}
	if err == nil {
		envelope.Fill(message, 0, "ok", result.traceID)
	} else {
		coded, ok := errs.Find(err)
		if !ok {
			coded = errs.ErrInternal
		}
		result.err, result.coded = err, coded
		envelope.Fill(message, coded.Code(), coded.Error(), result.traceID)
	}
	return connect.NewResponse((*T)(message))
}
