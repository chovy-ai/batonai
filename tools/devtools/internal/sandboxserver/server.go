// Package sandboxserver implements a local fake BatonAI server for verifying sandboxes without a cloud provider (§9.11.12).
package sandboxserver

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/shared/envelope"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	agentsandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1/agentsandboxv1connect"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

const (
	defaultSandboxID  = "sbx-local-1"
	readHeaderTimeout = 10 * time.Second
	shutdownBudget    = 5 * time.Second
)

// Registration records one Register call received from a sandbox.
type Registration struct {
	SandboxID string
	Kind      string
	Version   string
	Protocol  uint32
	At        time.Time
}

// StatusReport records one ReportStatus call received from a sandbox.
type StatusReport struct {
	Status string
	Idle   bool
	Reason string
	At     time.Time
}

// NativeReport records one ReportNativeRequest call received from an agent sandbox.
type NativeReport struct {
	SandboxID string
	Request   *daemonv1.NativeRequest
	At        time.Time
}

// Options configures fake server validation and behavior.
type Options struct {
	Token         string
	SandboxID     string
	AllowedKinds  []string
	AllowedProto  uint32
	RejectNextReg bool
}

// Server implements SandboxRegistryService and AgentSandboxReportService for local verification.
type Server struct {
	opts   Options
	logger *slog.Logger

	mu            sync.Mutex
	listener      net.Listener
	httpServer    *http.Server
	serveErr      chan error
	registrations []Registration
	statuses      []StatusReport
	natives       []NativeReport
	changed       chan struct{}
}

var (
	_ sandboxv1connect.SandboxRegistryServiceHandler         = (*Server)(nil)
	_ agentsandboxv1connect.AgentSandboxReportServiceHandler = (*Server)(nil)
)

// New constructs a local fake server.
func New(opts Options, logger *slog.Logger) *Server {
	if opts.SandboxID == "" {
		opts.SandboxID = defaultSandboxID
	}
	if opts.AllowedProto == 0 {
		opts.AllowedProto = 1
	}
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Server{
		opts:    opts,
		logger:  logger.With("module", "sandboxserver"),
		changed: make(chan struct{}),
	}
}

// Handler returns the authenticated HTTP handler serving both server-side sandbox services.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	opts := connect.WithHandlerOptions(envelope.JSONCodec())

	regPath, regHandler := sandboxv1connect.NewSandboxRegistryServiceHandler(s, opts)
	mux.Handle(regPath, regHandler)

	agentPath, agentHandler := agentsandboxv1connect.NewAgentSandboxReportServiceHandler(s, opts)
	mux.Handle(agentPath, agentHandler)

	return s.requireToken(mux)
}

// Start binds listenAddr and serves incoming sandbox RPCs.
func (s *Server) Start(ctx context.Context, listenAddr string) error {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", listenAddr)
	if err != nil {
		return fmt.Errorf("listen fake sandbox server %s: %w", listenAddr, err)
	}
	srv := &http.Server{
		Handler:           s.Handler(),
		ReadHeaderTimeout: readHeaderTimeout,
	}
	serveErr := make(chan error, 1)
	s.mu.Lock()
	s.listener = ln
	s.httpServer = srv
	s.serveErr = serveErr
	s.mu.Unlock()

	go func() {
		err := srv.Serve(ln)
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			serveErr <- err
		}
		close(serveErr)
	}()
	return nil
}

// URL returns the base HTTP URL of the started fake server.
func (s *Server) URL() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.listener == nil {
		return ""
	}
	return "http://" + s.listener.Addr().String()
}

// Close shuts down the fake server.
func (s *Server) Close(ctx context.Context) error {
	s.mu.Lock()
	srv := s.httpServer
	serveErr := s.serveErr
	s.mu.Unlock()
	if srv == nil {
		return nil
	}
	stopCtx, cancel := context.WithTimeout(ctx, shutdownBudget)
	defer cancel()
	err := srv.Shutdown(stopCtx)
	if err != nil {
		err = errors.Join(err, srv.Close())
	}
	if serveErr != nil {
		if sErr := <-serveErr; sErr != nil {
			err = errors.Join(err, sErr)
		}
	}
	if err != nil {
		return fmt.Errorf("close fake sandbox server: %w", err)
	}
	return nil
}

// Register implements SandboxRegistryService.Register.
func (s *Server) Register(
	_ context.Context,
	req *connect.Request[sandboxv1.RegisterRequest],
) (*connect.Response[sandboxv1.RegisterResponse], error) {
	msg := req.Msg
	if s.opts.RejectNextReg {
		return nil, connect.NewError(connect.CodeInvalidArgument, errors.New("sandbox rejected"))
	}
	if len(s.opts.AllowedKinds) > 0 && !slices.Contains(s.opts.AllowedKinds, msg.GetKind()) {
		return nil, connect.NewError(connect.CodeInvalidArgument, fmt.Errorf("unsupported kind %q", msg.GetKind()))
	}
	if msg.GetProtocol() != s.opts.AllowedProto {
		return nil, connect.NewError(connect.CodeFailedPrecondition, fmt.Errorf("unsupported protocol %d", msg.GetProtocol()))
	}

	rec := Registration{
		SandboxID: s.opts.SandboxID,
		Kind:      msg.GetKind(),
		Version:   msg.GetVersion(),
		Protocol:  msg.GetProtocol(),
		At:        time.Now(),
	}
	s.mu.Lock()
	s.registrations = append(s.registrations, rec)
	s.broadcastLocked()
	s.mu.Unlock()

	s.logger.Info("sandbox registered",
		"sandbox_id", rec.SandboxID, "kind", rec.Kind, "version", rec.Version, "protocol", rec.Protocol)
	res := &sandboxv1.RegisterResponse{
		Data: &sandboxv1.RegisterData{SandboxId: rec.SandboxID},
	}
	envelope.Fill(res, 0, "ok", "")
	return connect.NewResponse(res), nil
}

// ReportStatus implements SandboxRegistryService.ReportStatus.
func (s *Server) ReportStatus(
	_ context.Context,
	req *connect.Request[sandboxv1.ReportStatusRequest],
) (*connect.Response[sandboxv1.ReportStatusResponse], error) {
	st := req.Msg.GetStatus()
	rec := StatusReport{
		Status: st.GetStatus(),
		Idle:   st.GetIdle(),
		Reason: st.GetReason(),
		At:     time.Now(),
	}
	s.mu.Lock()
	s.statuses = append(s.statuses, rec)
	s.broadcastLocked()
	s.mu.Unlock()

	s.logger.Info("sandbox status reported", "status", rec.Status, "idle", rec.Idle, "reason", rec.Reason)
	res := &sandboxv1.ReportStatusResponse{Data: &sandboxv1.ReportStatusData{}}
	envelope.Fill(res, 0, "ok", "")
	return connect.NewResponse(res), nil
}

// ReportNativeRequest implements AgentSandboxReportService.ReportNativeRequest.
func (s *Server) ReportNativeRequest(
	_ context.Context,
	req *connect.Request[agentsandboxv1.ReportNativeRequestRequest],
) (*connect.Response[agentsandboxv1.ReportNativeRequestResponse], error) {
	rec := NativeReport{
		SandboxID: req.Msg.GetSandboxId(),
		Request:   req.Msg.GetRequest(),
		At:        time.Now(),
	}
	s.mu.Lock()
	s.natives = append(s.natives, rec)
	s.broadcastLocked()
	s.mu.Unlock()

	s.logger.Info("native request reported",
		"sandbox_id", rec.SandboxID, "request_id", rec.Request.GetRequestId())
	res := &agentsandboxv1.ReportNativeRequestResponse{Data: &agentsandboxv1.ReportNativeRequestData{}}
	envelope.Fill(res, 0, "ok", "")
	return connect.NewResponse(res), nil
}

// Registrations returns a copy of all received Register requests.
func (s *Server) Registrations() []Registration {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Registration, len(s.registrations))
	copy(out, s.registrations)
	return out
}

// StatusReports returns a copy of all received ReportStatus requests.
func (s *Server) StatusReports() []StatusReport {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]StatusReport, len(s.statuses))
	copy(out, s.statuses)
	return out
}

// NativeReports returns a copy of all received ReportNativeRequest calls.
func (s *Server) NativeReports() []NativeReport {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]NativeReport, len(s.natives))
	copy(out, s.natives)
	return out
}

// WaitForStatus blocks until any recorded StatusReport matches pred or ctx expires.
func (s *Server) WaitForStatus(ctx context.Context, pred func(StatusReport) bool) (StatusReport, error) {
	for {
		s.mu.Lock()
		snapshot := make([]StatusReport, len(s.statuses))
		copy(snapshot, s.statuses)
		ch := s.changed
		s.mu.Unlock()
		for _, report := range snapshot {
			if pred(report) {
				return report, nil
			}
		}
		select {
		case <-ch:
		case <-ctx.Done():
			return StatusReport{}, fmt.Errorf("wait for sandbox status: %w", ctx.Err())
		}
	}
}

// WaitForLatestStatus blocks until the most recent StatusReport matches pred or ctx expires.
func (s *Server) WaitForLatestStatus(ctx context.Context, pred func(StatusReport) bool) (StatusReport, error) {
	for {
		s.mu.Lock()
		var latest StatusReport
		hasLatest := len(s.statuses) > 0
		if hasLatest {
			latest = s.statuses[len(s.statuses)-1]
		}
		ch := s.changed
		s.mu.Unlock()
		if hasLatest && pred(latest) {
			return latest, nil
		}
		select {
		case <-ch:
		case <-ctx.Done():
			return StatusReport{}, fmt.Errorf("wait for latest sandbox status: %w", ctx.Err())
		}
	}
}

// WaitForNativeRequest blocks until a recorded NativeReport matches pred or ctx expires.
func (s *Server) WaitForNativeRequest(ctx context.Context, pred func(NativeReport) bool) (NativeReport, error) {
	for {
		s.mu.Lock()
		snapshot := make([]NativeReport, len(s.natives))
		copy(snapshot, s.natives)
		ch := s.changed
		s.mu.Unlock()
		for _, report := range snapshot {
			if pred(report) {
				return report, nil
			}
		}
		select {
		case <-ch:
		case <-ctx.Done():
			return NativeReport{}, fmt.Errorf("wait for native request: %w", ctx.Err())
		}
	}
}

func (s *Server) requireToken(next http.Handler) http.Handler {
	expected := []byte(s.opts.Token)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if len(expected) == 0 {
			next.ServeHTTP(w, r)
			return
		}
		const prefix = "Bearer "
		header := r.Header.Get("Authorization")
		if !strings.HasPrefix(header, prefix) || subtle.ConstantTimeCompare([]byte(header[len(prefix):]), expected) != 1 {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) broadcastLocked() {
	close(s.changed)
	s.changed = make(chan struct{})
}
