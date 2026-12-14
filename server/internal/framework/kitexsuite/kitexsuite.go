// Package kitexsuite configures Kitex servers and clients with BatonAI's conventions.
//
// Server options propagate the trace_id, turn coded errors (shared/errs) into Kitex business
// errors so the code reaches the gateway unchanged, map uncoded errors to errs.ErrInternal after
// logging them, and write an access log. Client options use the gRPC protocol, resolve the
// destination through DNS (a k8s headless Service) and balance with weighted round robin.
// See docs/server-design.md §8 and §10.
package kitexsuite

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/cloudwego/kitex/client"
	"github.com/cloudwego/kitex/pkg/endpoint"
	"github.com/cloudwego/kitex/pkg/kerrors"
	"github.com/cloudwego/kitex/pkg/loadbalance"
	"github.com/cloudwego/kitex/pkg/rpcinfo"
	"github.com/cloudwego/kitex/pkg/transmeta"
	"github.com/cloudwego/kitex/server"
	"github.com/cloudwego/kitex/transport"

	"github.com/chovy-ai/batonai/server/internal/framework/principal"
	"github.com/chovy-ai/batonai/server/internal/framework/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ServerConfig configures a backend process's Kitex server.
type ServerConfig struct {
	Address  string        // listen address, e.g. ":8888"
	ExitWait time.Duration // how long Stop waits for in-flight requests
	Logger   *slog.Logger
}

// Server returns the options for a backend process. Register each domain's Kitex service on the
// resulting server with its generated RegisterService.
func Server(cfg ServerConfig) ([]server.Option, error) {
	addr, err := resolveTCPAddr(cfg.Address)
	if err != nil {
		return nil, err
	}
	return []server.Option{
		server.WithServiceAddr(addr),
		server.WithMetaHandler(transmeta.ServerHTTP2Handler),
		server.WithExitWaitTime(cfg.ExitWait),
		server.WithMiddleware(serverMiddleware(cfg.Logger)),
	}, nil
}

func serverMiddleware(logger *slog.Logger) endpoint.Middleware {
	return func(next endpoint.Endpoint) endpoint.Endpoint {
		return func(ctx context.Context, req, resp any) error {
			start := time.Now()
			err := next(ctx, req, resp)
			ri := rpcinfo.GetRPCInfo(ctx)
			code, outErr := attachBizError(ctx, logger, ri, err)
			logRPC(ctx, logger, ri, code, time.Since(start))
			return outErr
		}
	}
}

// attachBizError converts any returned error into a Kitex BizStatusError and records it on
// rpcinfo.InvocationSetter so Kitex's gRPC transport emits biz-status trailers instead of
// encoding the error as a gRPC Internal transport failure. It returns the business status code
// for access logging and the error to return from the middleware.
func attachBizError(
	ctx context.Context,
	logger *slog.Logger,
	ri rpcinfo.RPCInfo,
	err error,
) (int32, error) {
	if err == nil {
		return recordedBizCode(ri), nil
	}
	bizErr := toBizError(ctx, logger, err)
	if ri != nil {
		if setter, ok := ri.Invocation().(rpcinfo.InvocationSetter); ok {
			setter.SetBizStatusErr(bizErr)
			return bizErr.BizStatusCode(), nil
		}
	}
	return bizErr.BizStatusCode(), bizErr
}

func recordedBizCode(ri rpcinfo.RPCInfo) int32 {
	if ri == nil {
		return 0
	}
	if be := ri.Invocation().BizStatusErr(); be != nil {
		return be.BizStatusCode()
	}
	return 0
}

func logRPC(ctx context.Context, logger *slog.Logger, ri rpcinfo.RPCInfo, code int32, dur time.Duration) {
	method := ""
	if ri != nil {
		method = ri.Invocation().ServiceName() + "/" + ri.Invocation().MethodName()
	}
	logger.InfoContext(ctx, "rpc", "method", method, "code", code,
		"duration_ms", dur.Milliseconds(), "trace_id", trace.ID(ctx))
}

// toBizError keeps a coded error's code and message, logging its occurrence fields; any other
// error is logged in full and replaced by errs.ErrInternal so internals never leave the process.
func toBizError(ctx context.Context, logger *slog.Logger, err error) kerrors.BizStatusErrorIface {
	if err == nil {
		return nil
	}
	if be, ok := errors.AsType[kerrors.BizStatusErrorIface](err); ok {
		return be
	}
	coded, ok := errs.Find(err)
	if !ok {
		logger.ErrorContext(ctx, "rpc failed", "error", err, "trace_id", trace.ID(ctx))
		coded = errs.ErrInternal
	} else {
		logger.WarnContext(ctx, "rpc business error", "error", err, "code", coded.Code(),
			"reason", coded.Reason(), "at", coded.At(), "fields", coded.Fields(), "trace_id", trace.ID(ctx))
	}
	return kerrors.NewBizStatusError(coded.Code(), coded.Error())
}

// ClientConfig configures a client of one backend process.
type ClientConfig struct {
	Address     string        // host:port of the destination's headless Service
	Timeout     time.Duration // per-call RPC timeout
	ServiceName string        // optional caller identity for kind=service principals (S23)
}

// Client returns the options for calling a backend process through its generated client.
// Calls are not retried: writes are not idempotent by default.
func Client(cfg ClientConfig) ([]client.Option, error) {
	resolver, err := newDNSResolver(cfg.Address)
	if err != nil {
		return nil, err
	}
	caller := cfg.ServiceName
	if caller == "" {
		caller = "internal"
	}
	return []client.Option{
		client.WithTransportProtocol(transport.GRPC),
		client.WithMetaHandler(transmeta.ClientHTTP2Handler),
		client.WithResolver(resolver),
		client.WithLoadBalancer(loadbalance.NewWeightedRoundRobinBalancer()),
		client.WithRPCTimeout(cfg.Timeout),
		client.WithMiddleware(clientPrincipalMiddleware(caller)),
	}, nil
}

func clientPrincipalMiddleware(serviceName string) endpoint.Middleware {
	return func(next endpoint.Endpoint) endpoint.Endpoint {
		return func(ctx context.Context, req, resp any) error {
			if _, ok := principal.FromContext(ctx); !ok {
				ctx = principal.WithPrincipal(ctx, &principal.Principal{
					Kind:    principal.KindService,
					Subject: serviceName,
				})
			}
			return next(ctx, req, resp)
		}
	}
}
