// Command core runs the core backend process: every domain's Kitex service in one process (S9, S21).
package main

import (
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/cloudwego/kitex/server"

	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	infohandler "github.com/chovy-ai/batonai/server/internal/core/handler/info"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info"
	"github.com/chovy-ai/batonai/server/internal/framework/kitexsuite"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type application struct {
	server server.Server
	logger *slog.Logger
}

func newApplication(svr server.Server, logger *slog.Logger) *application {
	return &application{server: svr, logger: logger}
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
	app.logger.Info("listening", "address", cfg.listen, "version", buildinfo.Version)
	// Run returns after SIGINT or SIGTERM, once in-flight requests finish (kitexsuite.ServerConfig.ExitWait).
	if err := app.server.Run(); err != nil {
		app.logger.Error("serve failed", "error", err)
		return 1
	}
	return 0
}

func infoDeps() info.Deps {
	return info.Deps{Version: buildinfo.Version, StartedAt: time.Now()}
}

func newServer(cfg *config, logger *slog.Logger, handler *infohandler.Handler) (server.Server, error) {
	opts, err := kitexsuite.Server(kitexsuite.ServerConfig{Address: cfg.listen, ExitWait: cfg.exitWait, Logger: logger})
	if err != nil {
		return nil, fmt.Errorf("configure kitex server: %w", err)
	}
	svr := server.NewServer(opts...)
	if err := infoservice.RegisterService(svr, handler); err != nil {
		return nil, fmt.Errorf("register InfoService: %w", err)
	}
	return svr, nil
}
