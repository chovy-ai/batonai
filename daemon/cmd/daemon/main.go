// Command daemon runs the BatonAI daemon HTTPS and WebSocket services.
package main

import (
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/config"
	"github.com/chovy-ai/batonai/daemon/internal/stream"
	"github.com/chovy-ai/batonai/daemon/internal/tlscert"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type application struct {
	server  *http.Server
	logger  *slog.Logger
	certs   tlscert.Store
	streams stream.Handler
}

func newApplication(server *http.Server, logger *slog.Logger, certs tlscert.Store, streams stream.Handler) *application {
	return &application{server: server, logger: logger, certs: certs, streams: streams}
}
func main() { os.Exit(run()) }
func run() int {
	cfg, err := config.Parse(os.Args[1:], os.Getenv("BATONAI_DAEMON_TOKEN"))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 2
	}
	if cfg.ShowVersion {
		fmt.Println(buildinfo.Version)
		return 0
	}
	app, cleanup, err := initApp(cfg)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	defer cleanup()
	identity, err := app.certs.Load()
	if err != nil {
		app.logger.Error("load TLS identity failed", "error", err)
		return 1
	}
	app.server.TLSConfig = &tls.Config{MinVersion: tls.VersionTLS12, Certificates: []tls.Certificate{identity.Certificate}}
	listener, err := (&net.ListenConfig{}).Listen(context.Background(), "tcp", cfg.ListenAddress())
	if err != nil {
		app.logger.Error("listen failed", "error", err)
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if cfg.ExitOnStdinEOF() {
		go func() { _, _ = io.Copy(io.Discard, os.Stdin); stop() }()
	}
	if err := writeReady(listener, &identity); err != nil {
		_ = listener.Close()
		app.logger.Error("ready handshake failed", "error", err)
		return 1
	}
	result := make(chan error, 1)
	go func() { result <- app.server.ServeTLS(listener, "", "") }()
	exitCode := 0
	select {
	case <-ctx.Done():
	case err := <-result:
		if !errors.Is(err, http.ErrServerClosed) {
			app.logger.Error("serve failed", "error", err)
			exitCode = 1
		}
	}
	shutdown, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if err := app.streams.Shutdown(shutdown); err != nil {
		app.logger.Error("stream shutdown failed", "error", err)
		exitCode = 1
	}
	if err := app.server.Shutdown(shutdown); err != nil {
		app.logger.Error("shutdown failed", "error", err)
		_ = app.server.Close()
		exitCode = 1
	}
	return exitCode
}

func writeReady(listener net.Listener, identity *tlscert.Identity) error {
	address, ok := listener.Addr().(*net.TCPAddr)
	if !ok {
		return errors.New("daemon listener has no TCP address")
	}
	message := struct {
		Event      string `json:"event"`
		Port       int    `json:"port"`
		Version    string `json:"version"`
		PID        int    `json:"pid"`
		CertSHA256 string `json:"certSha256"`
		CertPEM    string `json:"certPem"`
	}{"ready", address.Port, buildinfo.Version, os.Getpid(), identity.Fingerprint, identity.PEM}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		return fmt.Errorf("write ready handshake: %w", err)
	}
	return nil
}
