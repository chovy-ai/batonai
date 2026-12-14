// Command gateway runs the Hertz gateway: the only public entry, forwarding to backend Kitex services.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	"github.com/chovy-ai/batonai/server/internal/framework/hertzsuite"
	"github.com/chovy-ai/batonai/server/internal/framework/kitexsuite"
	"github.com/chovy-ai/batonai/server/internal/gateway/route"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type application struct {
	server *hertzsuite.Server
	logger *slog.Logger
}

func newApplication(s *hertzsuite.Server, logger *slog.Logger) *application {
	return &application{server: s, logger: logger}
}

func main() { os.Exit(run()) }

func run() int {
	cfg, err := parseConfig(os.Args[1:])
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 2
	}
	if cfg.showVersion {
		fmt.Println(buildinfo.Version)
		return 0
	}
	app, err := initApp(cfg)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	app.logger.Info("listening", "address", cfg.listen, "core", cfg.coreAddress, "version", buildinfo.Version)
	if err := app.server.Serve(ctx); err != nil {
		app.logger.Error("serve failed", "error", err)
		return 1
	}
	return 0
}

func newServer(cfg *config, logger *slog.Logger, clients route.Clients) *hertzsuite.Server {
	s := hertzsuite.New(hertzsuite.Config{
		Address: cfg.listen, MaxBodyBytes: cfg.maxBodyBytes, RequestTimeout: cfg.requestTimeout,
		ExitWait: cfg.exitWait, Logger: logger,
	})
	route.Register(s, clients)
	return s
}

func newClients(cfg *config) (route.Clients, error) {
	opts, err := kitexsuite.Client(kitexsuite.ClientConfig{Address: cfg.coreAddress, Timeout: cfg.requestTimeout})
	if err != nil {
		return route.Clients{}, fmt.Errorf("configure core client: %w", err)
	}
	info, err := infoservice.NewClient("core", opts...)
	if err != nil {
		return route.Clients{}, fmt.Errorf("create InfoService client: %w", err)
	}
	res, err := resourceservice.NewClient("core", opts...)
	if err != nil {
		return route.Clients{}, fmt.Errorf("create ResourceService client: %w", err)
	}
	return route.Clients{Info: info, Resource: res}, nil
}
