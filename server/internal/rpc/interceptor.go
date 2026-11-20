package rpc

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"log/slog"
	"runtime/debug"
	"strings"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Options installs response encoding and request logging on the server's Connect routes.
func Options(logger *slog.Logger) connect.HandlerOption {
	return connect.WithHandlerOptions(envelope.JSONCodec(), connect.WithInterceptors(connect.UnaryInterceptorFunc((accessLog{logger: logger}).wrap)))
}

type accessLog struct{ logger *slog.Logger }

func (a accessLog) wrap(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (res connect.AnyResponse, err error) {
		start := time.Now()
		id, err := newTraceID(req.Header().Get("Traceparent"))
		result := &requestResult{traceID: id}
		ctx = context.WithValue(ctx, requestKey{}, result)
		if info, ok := connect.CallInfoForHandlerContext(ctx); ok && id != "" {
			info.ResponseHeader().Set(envelope.TraceHeader, id)
		}
		defer func() {
			var stack []byte
			if value := recover(); value != nil {
				err = fmt.Errorf("recover panic: %v", value)
				stack = debug.Stack()
			}
			attrs := []any{"method", req.Spec().Procedure, "trace_id", id, "elapsed_ms", time.Since(start).Milliseconds()}
			if err != nil {
				if len(stack) != 0 {
					attrs = append(attrs, "stack", string(stack))
				}
				logFailure(ctx, a.logger, attrs, errs.ErrInternal, err)
				res, err = nil, errs.ErrInternal
				return
			}
			if result.err != nil {
				logFailure(ctx, a.logger, attrs, result.coded, result.err)
				return
			}
			a.logger.InfoContext(ctx, "Connect request", append(attrs, "code", 0)...)
		}()
		if err != nil {
			return nil, err
		}
		return next(ctx, req)
	}
}

func logFailure(ctx context.Context, logger *slog.Logger, attrs []any, coded *errs.Error, err error) {
	attrs = append(attrs, "code", coded.Code(), "reason", coded.Reason(), "source", coded.Source(), "at", coded.At(), "error", err.Error())
	level := slog.LevelWarn
	if coded.Code() == errs.ErrInternal.Code() {
		level = slog.LevelError
	}
	logger.Log(ctx, level, "Connect request", append(attrs, coded.Fields()...)...)
}

func newTraceID(parent string) (string, error) {
	if id := parentTraceID(parent); id != "" {
		return id, nil
	}
	var id [16]byte
	if _, err := io.ReadFull(rand.Reader, id[:]); err != nil {
		return "", fmt.Errorf("generate request trace ID: %w", err)
	}
	return hex.EncodeToString(id[:]), nil
}

func parentTraceID(parent string) string {
	parts := strings.Split(parent, "-")
	if len(parts) != 4 || len(parts[0]) != 2 || len(parts[1]) != 32 || len(parts[2]) != 16 || len(parts[3]) != 2 {
		return ""
	}
	if parts[0] == "ff" || parts[1] == "00000000000000000000000000000000" || parts[2] == "0000000000000000" {
		return ""
	}
	for _, part := range parts {
		if part != strings.ToLower(part) {
			return ""
		}
		if _, err := hex.DecodeString(part); err != nil {
			return ""
		}
	}
	return parts[1]
}
