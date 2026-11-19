// Package errmap is the daemon's only error-to-Connect mapping boundary (architecture §9.3.14).
//
// Modules define sentinel errors in their contracts; this package is the single table that turns
// them into a Connect code and a stable reason. Categories follow §9.3.14: invalid argument →
// InvalidArgument, not found → NotFound, disallowed state → FailedPrecondition, already exists →
// AlreadyExists, temporarily unavailable downstream → Unavailable, timeout → DeadlineExceeded,
// cancellation → Canceled, anything else → Internal. Add new module sentinels to rules.
package errmap

import (
	"context"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/structpb"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
)

type rule struct {
	err    error
	code   connect.Code
	reason string
}

// rules is the single mapping table. Order matters: the first match wins.
func rules() []rule {
	return []rule{
		{example.ErrNotFound, connect.CodeNotFound, "example_not_found"},
		{sqlite.ErrBusy, connect.CodeUnavailable, "database_busy"},
		{context.DeadlineExceeded, connect.CodeDeadlineExceeded, "request_deadline_exceeded"},
		{context.Canceled, connect.CodeCanceled, "request_canceled"},
	}
}

// Convert maps the original error chain and redacted message to a Connect error whose details
// carry the reason and trace ID. The returned error reports a details-encoding failure only.
func Convert(ctx context.Context, err error, message string) (*connect.Error, error) {
	code, reason := classify(err)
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

func classify(err error) (connect.Code, string) {
	for _, r := range rules() {
		if errors.Is(err, r.err) {
			return r.code, r.reason
		}
	}
	return connect.CodeInternal, "internal"
}
