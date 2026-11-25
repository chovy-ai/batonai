// Package errmap maps errors to daemon business codes and protocol failures.
package errmap

import (
	"context"
	"errors"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Classify finds the outermost coded error, or maps a standard context error or internal failure.
func Classify(err error) *errs.Error {
	if coded, ok := errs.Find(err); ok {
		return coded
	}
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		return errs.ErrTimeout
	case errors.Is(err, context.Canceled):
		return errs.ErrCancelled
	default:
		return errs.ErrInternal
	}
}

// Protocol maps an interceptor failure to Connect Internal with the request's trace and a safe message.
func Protocol(ctx context.Context, err error, message string) *connect.Error {
	result := connect.NewError(connect.CodeInternal, &protocolError{err: err, message: message})
	result.Meta().Set(trace.Header, trace.ID(ctx))
	return result
}

type protocolError struct {
	err     error
	message string
}

func (e *protocolError) Error() string { return e.message }
func (e *protocolError) Unwrap() error { return e.err }
