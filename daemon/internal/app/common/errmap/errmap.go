// Package errmap is the daemon's error-to-Connect mapping boundary.
package errmap

import (
	"context"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/structpb"

	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
)

// Match associates one module sentinel with a stable reason and protocol error code.
type Match struct {
	Err    error
	Code   connect.Code
	Reason string
}

// Convert maps the original error chain and redacted message to a Connect error.
func Convert(ctx context.Context, err error, message string, matches []Match) (*connect.Error, error) {
	code, reason := classify(err, matches)
	id := trace.ID(ctx)
	result := connect.NewError(code, errors.New(message))
	result.Meta().Set(trace.Header, id)
	detail, detailErr := connect.NewErrorDetail(&structpb.Struct{
		Fields: map[string]*structpb.Value{
			"reason":   structpb.NewStringValue(reason),
			"trace_id": structpb.NewStringValue(id),
		},
	})
	if detailErr != nil {
		return result, fmt.Errorf("encode Connect error details: %w", detailErr)
	}
	result.AddDetail(detail)
	return result, nil
}

func classify(err error, matches []Match) (connect.Code, string) {
	for _, match := range matches {
		if errors.Is(err, match.Err) {
			return match.Code, match.Reason
		}
	}
	switch {
	case errors.Is(err, context.Canceled):
		return connect.CodeCanceled, "request_canceled"
	case errors.Is(err, context.DeadlineExceeded):
		return connect.CodeDeadlineExceeded, "request_deadline_exceeded"
	default:
		return connect.CodeInternal, "internal"
	}
}
