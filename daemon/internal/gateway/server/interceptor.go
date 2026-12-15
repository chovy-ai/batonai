package server

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/errmap"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// isQuietAccessProcedure reports high-frequency polling/health RPCs whose successful responses
// are logged at DEBUG instead of INFO to avoid flooding executor logs while idle.
func isQuietAccessProcedure(procedure string) bool {
	return procedure == "/batonai.executor.v1.ExecutorService/GetStatus"
}

type accessLog struct {
	clock  clock.Clock
	ids    idgen.Generator
	tracer trace.Tracer
	logger *slog.Logger
	token  string
}

func (a *accessLog) wrap(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (res connect.AnyResponse, err error) {
		ctx, span := a.tracer.Start(ctx, req.Spec().Procedure, req.Header())
		defer span.End()
		ctx, result := reply.Track(ctx, a.redact)
		start := a.clock.Now()
		var requestID string
		defer func() {
			if recovered := recover(); recovered != nil {
				err = safego.Recovered(recovered)
			}
			attrs := []any{"method", req.Spec().Procedure, "request_id", requestID, "elapsed_ms", a.clock.Now().Sub(start).Milliseconds()}
			if err != nil {
				a.recordFailure(ctx, attrs, errs.ErrInternal, err)
				res, err = nil, fmt.Errorf("handle Connect request: %w", errmap.Protocol(ctx, err, a.redact(err.Error())))
				return
			}
			res.Header().Set(trace.Header, trace.ID(ctx))
			if result.Err != nil {
				a.recordFailure(ctx, attrs, result.Coded, result.Err)
				return
			}
			if isQuietAccessProcedure(req.Spec().Procedure) {
				a.logger.DebugContext(ctx, "Connect request", append(attrs, "code", 0)...)
				return
			}
			a.logger.InfoContext(ctx, "Connect request", append(attrs, "code", 0)...)
		}()
		id, err := a.ids.New()
		if err != nil {
			return nil, fmt.Errorf("assign request ID: %w", err)
		}
		requestID = id.String()
		return next(ctx, req)
	}
}

func (a *accessLog) recordFailure(ctx context.Context, attrs []any, coded *errs.Error, err error) {
	attrs = append(attrs, "code", coded.Code(), "reason", coded.Reason(), "source", coded.Source(), "at", coded.At(), "error", a.redact(err.Error()))
	fields := coded.Fields()
	for i, v := range fields {
		if text := fmt.Sprint(v); a.token != "" && strings.Contains(text, a.token) {
			fields[i] = a.redact(text)
		}
	}
	attrs = append(attrs, fields...)
	if panicErr, ok := errors.AsType[*safego.PanicError](err); ok {
		attrs = append(attrs, "stack", a.redact(string(panicErr.Stack)))
	}
	level := slog.LevelWarn
	if coded.Code() == errs.ErrInternal.Code() {
		level = slog.LevelError
	}
	a.logger.Log(ctx, level, "Connect request", attrs...)
}

func (a *accessLog) redact(message string) string {
	if a.token == "" {
		return message
	}
	return strings.ReplaceAll(message, a.token, "[redacted]")
}
