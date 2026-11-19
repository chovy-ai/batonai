package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/errmap"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
)

type accessLog struct {
	clock   clock.Clock
	ids     idgen.Generator
	tracer  trace.Tracer
	logger  *slog.Logger
	token   string
	matches []errmap.Match
}

func (a *accessLog) wrap(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (res connect.AnyResponse, err error) {
		ctx, span := a.tracer.Start(ctx, req.Spec().Procedure, req.Header())
		defer span.End()
		start := a.clock.Now()
		var requestID string
		defer func() {
			if recovered := recover(); recovered != nil {
				err = safego.Recovered(recovered)
			}
			res, err = a.record(ctx, req.Spec().Procedure, requestID, a.clock.Now().Sub(start).Milliseconds(), res, err)
		}()
		id, err := a.ids.New()
		if err != nil {
			return nil, fmt.Errorf("assign request ID: %w", err)
		}
		requestID = id.String()
		res, err = next(ctx, req)
		return res, err
	}
}

func (a *accessLog) record(ctx context.Context, method, requestID string, elapsed int64, res connect.AnyResponse, err error) (connect.AnyResponse, error) {
	attrs := []any{"method", method, "request_id", requestID, "elapsed_ms", elapsed}
	if err == nil {
		res.Header().Set(trace.Header, trace.ID(ctx))
		a.logger.InfoContext(ctx, "Connect request", append(attrs, "code", "ok")...)
		return res, nil
	}
	message := err.Error()
	if a.token != "" {
		message = strings.ReplaceAll(message, a.token, "[redacted]")
	}
	mapped, detailErr := errmap.Convert(ctx, err, message, a.matches)
	attrs = append(attrs, "code", mapped.Code().String(), "error", message)
	if panicErr, ok := errors.AsType[*safego.PanicError](err); ok {
		attrs = append(attrs, "stack", string(panicErr.Stack))
	}
	if detailErr != nil {
		attrs = append(attrs, "details_error", detailErr)
	}
	a.logger.WarnContext(ctx, "Connect request", attrs...)
	return nil, fmt.Errorf("handle Connect request: %w", mapped)
}
