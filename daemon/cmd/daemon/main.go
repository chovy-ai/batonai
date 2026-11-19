// Command daemon runs the BatonAI daemon HTTPS and WebSocket services.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/chovy-ai/batonai/daemon/internal/app/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

type application struct {
	bootstrap *bootstrap.Application
	server    httpserver.Server
	logger    *slog.Logger
}

func newApplication(lifecycle *bootstrap.Application, server httpserver.Server, logger *slog.Logger) *application {
	return &application{bootstrap: lifecycle, server: server, logger: logger}
}

func main() { os.Exit(run()) }

func run() int {
	cfg, err := config.Parse(os.Args[1:], os.Getenv("BATONAI_DAEMON_TOKEN"))
	if err != nil {
		return writeFatal(handshake.ConfigInvalid, err)
	}
	if cfg.ShowVersion {
		fmt.Println(buildinfo.Version)
		return 0
	}
	app, cleanup, err := initApp(cfg)
	if err != nil {
		return writeFatal(handshake.RuntimeUnrecoverable, err)
	}
	ctx, force, closeSignals := processContext(cfg.ExitOnStdinEOF(), app.logger)
	defer closeSignals()
	err = app.bootstrap.Run(ctx, force, app.writeReady)
	var exit *lifecycle.ExitError
	if !errors.As(err, &exit) {
		cleanup()
		if err != nil {
			return writeFatal(handshake.RuntimeUnrecoverable, err)
		}
		return 0
	}
	if len(exit.Unfinished) == 0 && !exit.Forced {
		cleanup()
	} else {
		app.logger.Error("lifecycle did not finish", "units", exit.Unfinished, "forced", exit.Forced)
	}
	if exit.Cause == nil {
		return 0
	}
	return writeFatal(exitReason(exit.Cause), exit.Cause)
}

func processContext(exitOnEOF bool, logger *slog.Logger) (context.Context, <-chan struct{}, func()) {
	ctx, cancel := context.WithCancel(context.Background())
	signals := make(chan os.Signal, 2)
	finished, force := make(chan struct{}), make(chan struct{})
	signal.Notify(signals, os.Interrupt, syscall.SIGTERM)
	onPanic := func(value any) {
		logger.Error("shutdown watcher panicked", "error", value)
		cancel()
	}
	safego.Go(func() {
		select {
		case <-signals:
			cancel()
		case <-finished:
			return
		}
		select {
		case <-signals:
			close(force)
		case <-finished:
		}
	}, onPanic)
	if exitOnEOF {
		safego.Go(func() {
			if _, err := io.Copy(io.Discard, os.Stdin); err != nil {
				logger.Warn("read daemon stdin failed", "error", err)
			}
			cancel()
		}, onPanic)
	}
	return ctx, force, func() {
		signal.Stop(signals)
		close(finished)
		cancel()
	}
}

func (a *application) writeReady() error {
	fingerprint, pem := a.server.Certificate()
	message := handshake.Ready{
		Event: "ready", Port: int(a.server.Addr().Port()), Version: buildinfo.Version,
		PID: os.Getpid(), CertSHA256: fingerprint, CertPEM: pem,
	}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		return fmt.Errorf("write ready handshake: %w", err)
	}
	return nil
}

func exitReason(cause error) handshake.Reason {
	var failure *handshake.ProcessError
	switch {
	case errors.As(cause, &failure):
		return failure.Reason
	case errors.Is(cause, lifecycle.ErrStartupTimeout):
		return handshake.StartupTimeout
	default:
		return handshake.RuntimeUnrecoverable
	}
}

func writeFatal(reason handshake.Reason, cause error) int {
	message := handshake.Fatal{Event: "fatal", Reason: reason, ErrMsg: cause.Error()}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		fmt.Fprintf(os.Stderr, "write fatal handshake: %v\n", err)
	}
	return reason.ExitCode()
}
