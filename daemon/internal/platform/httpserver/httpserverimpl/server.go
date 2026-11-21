// Package httpserverimpl owns the loopback listener and HTTP server lifecycle.
package httpserverimpl

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"sync/atomic"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/infra/tlscert"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver"
	"github.com/chovy-ai/batonai/shared/handshake"
)

// Server loads its TLS identity, listens, and drains requests using the lifecycle budget.
type Server struct {
	config    config.Values
	server    *http.Server
	listener  net.Listener
	routes    http.Handler
	addr      netip.AddrPort
	identity  tlscert.Identity
	accepting atomic.Bool
}

var (
	_ httpserver.Server = (*Server)(nil)
	_ lifecycle.Starter = (*Server)(nil)
	_ lifecycle.Runner  = (*Server)(nil)
	_ lifecycle.Stopper = (*Server)(nil)
)

// ProviderSet binds the listener contract for the composition root.
var ProviderSet = wire.NewSet(New, wire.Bind(new(httpserver.Server), new(*Server)))

// New constructs the HTTP server without loading files or binding sockets.
func New(cfg config.Values, logger *slog.Logger) *Server {
	s := &Server{config: cfg}
	s.server = &http.Server{
		Addr:              cfg.ListenAddress(),
		ErrorLog:          slog.NewLogLogger(logger.With("module", "httpserver").Handler(), slog.LevelWarn),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !s.accepting.Load() {
				http.Error(w, "daemon is shutting down", http.StatusServiceUnavailable)
				return
			}
			s.routes.ServeHTTP(w, r)
		}),
	}
	return s
}

// SetHandler attaches the routes during composition, before the listener starts.
func (s *Server) SetHandler(routes http.Handler) { s.routes = routes }

// Starting loads the TLS identity and binds the configured loopback address.
func (s *Server) Starting(ctx context.Context) error {
	if s.routes == nil {
		return errors.New("daemon HTTP routes are not configured")
	}
	identity, err := tlscert.Load(s.config.TLSDirectory())
	if err != nil {
		return &handshake.ProcessError{Reason: handshake.TLSUnavailable, Err: fmt.Errorf("load TLS identity: %w", err)}
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, "tcp", s.server.Addr)
	if err != nil {
		return &handshake.ProcessError{Reason: handshake.ListenFailed, Err: fmt.Errorf("listen on loopback: %w", err)}
	}
	addr, err := netip.ParseAddrPort(listener.Addr().String())
	if err != nil {
		return &handshake.ProcessError{Reason: handshake.ListenFailed, Err: errors.Join(fmt.Errorf("read listener address: %w", err), listener.Close())}
	}
	s.identity, s.listener, s.addr = identity, listener, addr
	s.server.TLSConfig = &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{identity.Certificate}}
	s.accepting.Store(true)
	return nil
}

// Running serves TLS requests until Stopping invokes HTTP shutdown.
func (s *Server) Running(ctx context.Context) error {
	err := s.server.ServeTLS(s.listener, "", "")
	if err != nil && (!errors.Is(err, http.ErrServerClosed) || ctx.Err() == nil) {
		return fmt.Errorf("serve daemon HTTPS: %w", err)
	}
	return nil
}

// Stopping rejects new requests and drains existing HTTP requests.
func (s *Server) Stopping(ctx context.Context, _ error) error {
	s.accepting.Store(false)
	if err := s.server.Shutdown(ctx); err != nil {
		return fmt.Errorf("drain daemon HTTPS: %w", err)
	}
	// Startup may have been canceled before Serve took ownership of the listener.
	if err := s.listener.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return fmt.Errorf("close daemon listener: %w", err)
	}
	return nil
}

// Addr returns the loopback address reserved during Starting.
func (s *Server) Addr() netip.AddrPort { return s.addr }

// Certificate returns the public identity for the ready handshake.
func (s *Server) Certificate() (string, string) { return s.identity.Fingerprint, s.identity.PEM }
