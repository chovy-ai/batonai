package kitexsuite

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"sync/atomic"
	"testing"
	"time"

	"github.com/cloudwego/kitex/client"
	"github.com/cloudwego/kitex/pkg/kerrors"
	"github.com/cloudwego/kitex/pkg/serviceinfo"
	"github.com/cloudwego/kitex/pkg/streaming"
	"github.com/cloudwego/kitex/server"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/shared/errs"
)

func TestToBizError(t *testing.T) {
	t.Parallel()
	logger := slog.New(slog.DiscardHandler)
	ctx := t.Context()
	if err := toBizError(ctx, logger, nil); err != nil {
		t.Fatalf("nil became %v", err)
	}
	for _, tc := range []struct {
		name string
		in   error
		code int32
		msg  string
	}{
		{"coded error keeps its code", fmt.Errorf("load thing: %w", errs.ErrInvalidArgument.With("thing_id", "t1")), errs.ErrInvalidArgument.Code(), errs.ErrInvalidArgument.Error()},
		{"uncoded error hides details", errors.New("pq: relation does not exist"), errs.ErrInternal.Code(), errs.ErrInternal.Error()},
		{"business error passes through", kerrors.NewBizStatusError(1, "x"), 1, "x"},
	} {
		be := toBizError(ctx, logger, tc.in)
		if be == nil || be.BizStatusCode() != tc.code || be.BizMessage() != tc.msg {
			t.Errorf("%s: got %v", tc.name, be)
		}
	}
}

func TestDNSResolver(t *testing.T) {
	t.Parallel()
	if _, err := newDNSResolver("no-port"); err == nil {
		t.Fatal("address without port was accepted")
	}
	r, err := newDNSResolver("localhost:8888")
	if err != nil {
		t.Fatal(err)
	}
	result, err := r.Resolve(t.Context(), r.Target(t.Context(), nil))
	if err != nil {
		t.Fatal(err)
	}
	if len(result.Instances) == 0 || !result.Cacheable || result.CacheKey != "localhost:8888" {
		t.Fatalf("got %+v", result)
	}
	for _, in := range result.Instances {
		if _, port, err := net.SplitHostPort(in.Address().String()); err != nil || port != "8888" {
			t.Errorf("instance %s lost the port", in.Address())
		}
	}
}

type echoService interface {
	Ping(ctx context.Context, req *emptypb.Empty) (*emptypb.Empty, error)
}

type echoHandler struct {
	err atomic.Pointer[error]
}

func (h *echoHandler) Ping(_ context.Context, _ *emptypb.Empty) (*emptypb.Empty, error) {
	if p := h.err.Load(); p != nil {
		return nil, *p
	}
	return &emptypb.Empty{}, nil
}

type emptyArgs struct{ Req *emptypb.Empty }

func (a *emptyArgs) Marshal(_ []byte) ([]byte, error) {
	if a.Req == nil {
		return nil, nil
	}
	return proto.Marshal(a.Req)
}

func (a *emptyArgs) Unmarshal(in []byte) error {
	a.Req = &emptypb.Empty{}
	return proto.Unmarshal(in, a.Req)
}

type emptyResult struct{ Success *emptypb.Empty }

func (r *emptyResult) Marshal(_ []byte) ([]byte, error) {
	if r.Success == nil {
		return nil, nil
	}
	return proto.Marshal(r.Success)
}

func (r *emptyResult) Unmarshal(in []byte) error {
	r.Success = &emptypb.Empty{}
	return proto.Unmarshal(in, r.Success)
}

func echoPingHandler(ctx context.Context, handler any, arg, result any) error {
	svc, ok := handler.(echoService)
	if !ok {
		return errors.New("unexpected handler type")
	}
	switch s := arg.(type) {
	case *streaming.Args:
		req := new(emptypb.Empty)
		if err := s.Stream.RecvMsg(req); err != nil {
			return err
		}
		resp, err := svc.Ping(ctx, req)
		if err != nil {
			return err
		}
		return s.Stream.SendMsg(resp)
	case *emptyArgs:
		resp, err := svc.Ping(ctx, s.Req)
		if err != nil {
			return err
		}
		res, ok := result.(*emptyResult)
		if !ok {
			return errors.New("unexpected result type")
		}
		res.Success = resp
		return nil
	default:
		return errors.New("unexpected args type")
	}
}

func echoServiceInfo() *serviceinfo.ServiceInfo {
	return &serviceinfo.ServiceInfo{
		ServiceName:  "EchoService",
		HandlerType:  (*echoService)(nil),
		PayloadCodec: serviceinfo.Protobuf,
		Methods: map[string]serviceinfo.MethodInfo{
			"Ping": serviceinfo.NewMethodInfo(
				echoPingHandler,
				func() any { return &emptyArgs{} },
				func() any { return &emptyResult{} },
				false,
				serviceinfo.WithStreamingMode(serviceinfo.StreamingUnary),
			),
		},
		Extra: map[string]any{"PackageName": "test.echo.v1"},
	}
}

func reserveLoopbackAddr(t *testing.T) string {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("reserve loopback port: %v", err)
	}
	addr := ln.Addr().String()
	if err := ln.Close(); err != nil {
		t.Fatalf("release loopback port: %v", err)
	}
	return addr
}

func waitTCPReady(t *testing.T, addr string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	dialer := net.Dialer{Timeout: 100 * time.Millisecond}
	ticker := time.NewTicker(20 * time.Millisecond)
	defer ticker.Stop()
	for {
		conn, err := dialer.DialContext(ctx, "tcp", addr)
		if err == nil {
			if closeErr := conn.Close(); closeErr != nil {
				t.Fatalf("close probe connection: %v", closeErr)
			}
			return
		}
		select {
		case <-ctx.Done():
			t.Fatalf("kitex test server did not start listening on %s: %v", addr, err)
		case <-ticker.C:
		}
	}
}

func TestBizErrorPropagatesOverGRPC(t *testing.T) {
	t.Parallel()
	addr := reserveLoopbackAddr(t)
	opts, err := Server(ServerConfig{
		Address:  addr,
		ExitWait: time.Second,
		Logger:   slog.New(slog.DiscardHandler),
	})
	if err != nil {
		t.Fatalf("Server(): %v", err)
	}
	svr := server.NewServer(opts...)
	handler := &echoHandler{}
	if err := svr.RegisterService(echoServiceInfo(), handler); err != nil {
		t.Fatalf("RegisterService(): %v", err)
	}
	runErr := make(chan error, 1)
	go func() { runErr <- svr.Run() }()
	t.Cleanup(func() {
		if stopErr := svr.Stop(); stopErr != nil {
			t.Errorf("svr.Stop(): %v", stopErr)
		}
		if err := <-runErr; err != nil {
			t.Errorf("svr.Run(): %v", err)
		}
	})
	waitTCPReady(t, addr)

	cliOpts, err := Client(ClientConfig{Address: addr, Timeout: 5 * time.Second})
	if err != nil {
		t.Fatalf("Client(): %v", err)
	}
	cliOpts = append(cliOpts, client.WithDestService("EchoService"))
	cli, err := client.NewClient(echoServiceInfo(), cliOpts...)
	if err != nil {
		t.Fatalf("client.NewClient(): %v", err)
	}

	call := func() error {
		return cli.Call(t.Context(), "Ping", &emptyArgs{Req: &emptypb.Empty{}}, &emptyResult{})
	}

	// 1. Success path.
	if err := call(); err != nil {
		t.Fatalf("success call failed: %v", err)
	}

	// 2. Coded shared/errs error preserves exact code and message over gRPC.
	codedErr := fmt.Errorf("get resource: %w", errs.ErrInvalidArgument.With("resource_id", "r1"))
	handler.err.Store(&codedErr)
	got := call()
	be, ok := kerrors.FromBizStatusError(got)
	if !ok {
		t.Fatalf("expected BizStatusError over gRPC for coded error, got %T: %v", got, got)
	}
	if be.BizStatusCode() != errs.ErrInvalidArgument.Code() || be.BizMessage() != errs.ErrInvalidArgument.Error() {
		t.Errorf("coded error mismatch: got (%d, %q), want (%d, %q)",
			be.BizStatusCode(), be.BizMessage(), errs.ErrInvalidArgument.Code(), errs.ErrInvalidArgument.Error())
	}

	// 3. Uncoded error is sanitized to errs.ErrInternal over gRPC without leaking internals.
	rawErr := errors.New("pq: relation resource.resource does not exist")
	handler.err.Store(&rawErr)
	got = call()
	be, ok = kerrors.FromBizStatusError(got)
	if !ok {
		t.Fatalf("expected BizStatusError over gRPC for uncoded error, got %T: %v", got, got)
	}
	if be.BizStatusCode() != errs.ErrInternal.Code() || be.BizMessage() != errs.ErrInternal.Error() {
		t.Errorf("uncoded error mismatch: got (%d, %q), want (%d, %q)",
			be.BizStatusCode(), be.BizMessage(), errs.ErrInternal.Code(), errs.ErrInternal.Error())
	}

	// 4. Direct BizStatusError returned by a handler still propagates unchanged.
	directBiz := error(kerrors.NewBizStatusError(301001, "resource not found"))
	handler.err.Store(&directBiz)
	got = call()
	be, ok = kerrors.FromBizStatusError(got)
	if !ok {
		t.Fatalf("expected BizStatusError over gRPC for direct biz error, got %T: %v", got, got)
	}
	if be.BizStatusCode() != 301001 || be.BizMessage() != "resource not found" {
		t.Errorf("direct biz error mismatch: got (%d, %q), want (301001, %q)",
			be.BizStatusCode(), be.BizMessage(), "resource not found")
	}
}
