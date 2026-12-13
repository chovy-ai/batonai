// Package httpserverimpl implements the authenticated sandbox HTTP server and SandboxService RPCs.
package httpserverimpl

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"runtime/debug"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

const (
	readHeaderTimeout = 10 * time.Second
	shutdownBudget    = 5 * time.Second
)

type requestKey struct{}

type requestResult struct {
	traceID string
	err     error
	coded   *errs.Error
}

// Server listens on plain HTTP behind the provider's TLS edge and enforces control-key auth.
type Server struct {
	listenAddr string
	controlKey string
	controller httpserver.Controller
	routes     []runtime.Route
	logger     *slog.Logger

	mu       sync.Mutex
	listener net.Listener
	server   *http.Server
	serveErr chan error
}

var (
	_ httpserver.Server                      = (*Server)(nil)
	_ sandboxv1connect.SandboxServiceHandler = (*Server)(nil)
)

// New constructs an unstarted sandbox HTTP server.
func New(listenAddr, controlKey string, controller httpserver.Controller, routes []runtime.Route, logger *slog.Logger) *Server {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Server{
		listenAddr: listenAddr,
		controlKey: controlKey,
		controller: controller,
		routes:     routes,
		logger:     logger.With("module", "httpserver"),
	}
}

// Handler returns the authenticated HTTP mux for testing or serving.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	opts := connect.WithHandlerOptions(
		envelope.JSONCodec(),
		connect.WithInterceptors(connect.UnaryInterceptorFunc(s.accessLog)),
	)
	path, rpcHandler := sandboxv1connect.NewSandboxServiceHandler(s, opts)
	mux.Handle(path, rpcHandler)

	for _, r := range s.routes {
		route := r
		mux.Handle(route.Pattern, s.wrapKindRoute(route))
	}
	return s.requireControlKey(mux)
}

// Start binds the TCP listener and begins serving requests.
func (s *Server) Start(ctx context.Context) error {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", s.listenAddr)
	if err != nil {
		return fmt.Errorf("listen sandbox http %s: %w", s.listenAddr, err)
	}
	srv := &http.Server{
		Handler:           s.Handler(),
		ReadHeaderTimeout: readHeaderTimeout,
	}
	serveErr := make(chan error, 1)
	s.mu.Lock()
	s.listener = ln
	s.server = srv
	s.serveErr = serveErr
	s.mu.Unlock()

	go func() {
		err := srv.Serve(ln)
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			s.logger.Error("sandbox http server failed", "error", err)
			serveErr <- err
		}
		close(serveErr)
	}()
	s.logger.Info("sandbox http server listening", "addr", ln.Addr().String())
	return nil
}

// Addr returns the bound TCP address once Start has succeeded.
func (s *Server) Addr() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.listener == nil {
		return ""
	}
	return s.listener.Addr().String()
}

// Close gracefully drains active HTTP requests and closes the listener.
func (s *Server) Close(ctx context.Context) error {
	s.mu.Lock()
	srv := s.server
	serveErr := s.serveErr
	s.mu.Unlock()
	if srv == nil {
		return nil
	}
	shutdownCtx, cancel := context.WithTimeout(ctx, shutdownBudget)
	defer cancel()
	err := srv.Shutdown(shutdownCtx)
	if err != nil {
		closeErr := srv.Close()
		err = errors.Join(err, closeErr)
	}
	if serveErr != nil {
		if sErr := <-serveErr; sErr != nil {
			err = errors.Join(err, sErr)
		}
	}
	if err != nil {
		return fmt.Errorf("close sandbox http server: %w", err)
	}
	return nil
}

// GetStatus returns the sandbox identity and current status without mutating state.
func (s *Server) GetStatus(
	ctx context.Context,
	_ *connect.Request[sandboxv1.GetStatusRequest],
) (*connect.Response[sandboxv1.GetStatusResponse], error) {
	sandboxID, kind, version, status := s.controller.GetStatus()
	return reply(ctx, &sandboxv1.GetStatusResponse{
		Data: &sandboxv1.GetStatusData{
			SandboxId: sandboxID,
			Kind:      kind,
			Version:   version,
			Status: &sandboxv1.SandboxStatus{
				Status: status.Status,
				Idle:   status.Idle,
				Reason: status.Reason,
			},
		},
	}, nil), nil
}

// Drain stops accepting new work on the sandbox.
func (s *Server) Drain(
	ctx context.Context,
	_ *connect.Request[sandboxv1.DrainRequest],
) (*connect.Response[sandboxv1.DrainResponse], error) {
	err := s.controller.Drain(ctx)
	return reply(ctx, &sandboxv1.DrainResponse{Data: &sandboxv1.DrainData{}}, err), nil
}

// Shutdown triggers graceful termination of the sandbox process.
func (s *Server) Shutdown(
	ctx context.Context,
	_ *connect.Request[sandboxv1.ShutdownRequest],
) (*connect.Response[sandboxv1.ShutdownResponse], error) {
	err := s.controller.Shutdown(ctx)
	return reply(ctx, &sandboxv1.ShutdownResponse{Data: &sandboxv1.ShutdownData{}}, err), nil
}

func (s *Server) requireControlKey(next http.Handler) http.Handler {
	expected := []byte(s.controlKey)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, ok := bearerToken(r.Header.Get("Authorization"))
		if !ok || subtle.ConstantTimeCompare([]byte(token), expected) != 1 {
			// Architecture §9.11.10: constant-time check, HTTP 401 with empty body.
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) wrapKindRoute(route runtime.Route) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if route.RequireReady && !s.controller.IsReady() {
			writeNotReady(w, r)
			return
		}
		route.Handler.ServeHTTP(w, r)
	})
}

func (s *Server) accessLog(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (res connect.AnyResponse, err error) {
		start := time.Now()
		traceID := resolveTraceID(req.Header())
		result := &requestResult{traceID: traceID}
		ctx = context.WithValue(ctx, requestKey{}, result)
		if info, ok := connect.CallInfoForHandlerContext(ctx); ok && traceID != "" {
			info.ResponseHeader().Set(envelope.TraceHeader, traceID)
		}
		defer func() {
			var stack []byte
			if recovered := recover(); recovered != nil {
				err = fmt.Errorf("recover panic: %v", recovered)
				stack = debug.Stack()
			}
			attrs := []any{"method", req.Spec().Procedure, "trace_id", traceID, "elapsed_ms", time.Since(start).Milliseconds()}
			if err != nil {
				if len(stack) != 0 {
					attrs = append(attrs, "stack", string(stack))
				}
				logFailure(ctx, s.logger, attrs, errs.ErrInternal, err)
				res, err = nil, errs.ErrInternal
				return
			}
			if result.err != nil {
				logFailure(ctx, s.logger, attrs, result.coded, result.err)
				return
			}
			s.logger.InfoContext(ctx, "Connect request", append(attrs, "code", 0)...)
		}()
		return next(ctx, req)
	}
}

func writeNotReady(w http.ResponseWriter, r *http.Request) {
	traceID := resolveTraceID(r.Header)
	w.Header().Set("Content-Type", "application/json")
	if traceID != "" {
		w.Header().Set(envelope.TraceHeader, traceID)
	}
	status := http.StatusOK
	if strings.EqualFold(r.Header.Get("Upgrade"), "websocket") {
		status = http.StatusServiceUnavailable
	}
	w.WriteHeader(status)
	payload := struct {
		Code    int32  `json:"code"`
		Msg     string `json:"msg"`
		TraceID string `json:"trace_id"`
	}{
		Code:    runtime.ErrNotReady.Code(),
		Msg:     runtime.ErrNotReady.Error(),
		TraceID: traceID,
	}
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		// Client disconnected before reading the not-ready envelope.
		return
	}
}

func bearerToken(header string) (string, bool) {
	const prefix = "Bearer "
	if !strings.HasPrefix(header, prefix) {
		return "", false
	}
	token := header[len(prefix):]
	if token == "" {
		return "", false
	}
	return token, true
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
		coded, found := errs.Find(err)
		if !found {
			coded = errs.ErrInternal
		}
		result.err, result.coded = err, coded
		envelope.Fill(message, coded.Code(), coded.Error(), result.traceID)
	}
	return connect.NewResponse((*T)(message))
}

func logFailure(ctx context.Context, logger *slog.Logger, attrs []any, coded *errs.Error, err error) {
	attrs = append(attrs, "code", coded.Code(), "reason", coded.Reason(), "source", coded.Source(), "at", coded.At(), "error", err.Error())
	level := slog.LevelWarn
	if coded.Code() == errs.ErrInternal.Code() {
		level = slog.LevelError
	}
	logger.Log(ctx, level, "Connect request", append(attrs, coded.Fields()...)...)
}

func resolveTraceID(header http.Header) string {
	if id := strings.TrimSpace(header.Get(envelope.TraceHeader)); id != "" {
		return id
	}
	if id := parentTraceID(header.Get("Traceparent")); id != "" {
		return id
	}
	var raw [16]byte
	if _, err := io.ReadFull(rand.Reader, raw[:]); err != nil {
		return ""
	}
	return hex.EncodeToString(raw[:])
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
