// Command server runs the BatonAI server HTTP service.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/server/internal/config"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type application struct {
	server *http.Server
	logger *slog.Logger
}

func newApplication(server *http.Server, logger *slog.Logger) *application {
	return &application{server: server, logger: logger}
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
	listener, err := (&net.ListenConfig{}).Listen(context.Background(), "tcp", cfg.ListenAddress())
	if err != nil {
		app.logger.Error("listen failed", "error", err)
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	app.logger.Info("listening", "address", listener.Addr().String())
	result := make(chan error, 1)
	go func() { result <- app.server.Serve(listener) }()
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
	if err := app.server.Shutdown(shutdown); err != nil {
		app.logger.Error("shutdown failed", "error", err)
		_ = app.server.Close()
		exitCode = 1
	}
	return exitCode
}
