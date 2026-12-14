// Command core runs the core backend process: every domain's Kitex service in one process (S9, S21).
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/cloudwego/kitex/server"

	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	infohandler "github.com/chovy-ai/batonai/server/internal/core/handler/info"
	resourcehandler "github.com/chovy-ai/batonai/server/internal/core/handler/resource"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource"
	"github.com/chovy-ai/batonai/server/internal/framework/kitexsuite"
	"github.com/chovy-ai/batonai/server/internal/infra/blob"
	"github.com/chovy-ai/batonai/server/internal/infra/blob/blobimpl"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
	"github.com/chovy-ai/batonai/server/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

const startupTimeout = 15 * time.Second

type resourceBundle struct {
	handler *resourcehandler.Handler
	close   func()
}

type application struct {
	server server.Server
	logger *slog.Logger
	close  func()
}

func newApplication(svr server.Server, logger *slog.Logger, res *resourceBundle) *application {
	closeFn := func() {}
	if res != nil && res.close != nil {
		closeFn = res.close
	}
	return &application{server: svr, logger: logger, close: closeFn}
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
	ctx, cancel := context.WithTimeout(context.Background(), startupTimeout)
	app, err := initApp(ctx, cfg)
	cancel()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	defer app.close()
	app.logger.Info("listening", "address", cfg.listen, "version", buildinfo.Version)
	// Run returns after SIGINT or SIGTERM, once in-flight requests finish (kitexsuite.ServerConfig.ExitWait).
	if err := app.server.Run(); err != nil {
		app.logger.Error("serve failed", "error", err)
		return 1
	}
	return 0
}

func newOptionalResource(ctx context.Context, cfg *config, logger *slog.Logger) (*resourceBundle, error) {
	if !cfg.resourceConfigured() {
		logger.Warn("resource service disabled: DATABASE_URL and COS_* are not configured")
		return &resourceBundle{close: func() {}}, nil
	}
	return initResource(ctx, cfg)
}

func newResourceBundle(h *resourcehandler.Handler, st store.Service) *resourceBundle {
	return &resourceBundle{handler: h, close: st.Close}
}

func newStore(ctx context.Context, cfg *config) (store.Service, error) {
	pool, err := storeimpl.Open(ctx, store.Config{DSN: cfg.databaseURL})
	if err != nil {
		return nil, fmt.Errorf("open postgres store: %w", err)
	}
	return pool, nil
}

func newBlob(cfg *config) (blob.Service, error) {
	cos, err := blobimpl.NewCOS(&blob.Config{
		Region:        cfg.cosRegion,
		SecretID:      cfg.cosSecretID,
		SecretKey:     cfg.cosSecretKey,
		PrivateBucket: cfg.cosPrivateBucket,
		PublicBucket:  cfg.cosPublicBucket,
		PublicBaseURL: cfg.cosPublicBaseURL,
	})
	if err != nil {
		return nil, fmt.Errorf("configure cos blob store: %w", err)
	}
	return cos, nil
}

func infoDeps() info.Deps {
	return info.Deps{Version: buildinfo.Version, StartedAt: time.Now()}
}

func resourceDeps(st store.Service, b blob.Service) *resource.Deps {
	return &resource.Deps{Store: st, Blob: b}
}

func newServer(
	cfg *config,
	logger *slog.Logger,
	infoH *infohandler.Handler,
	res *resourceBundle,
) (server.Server, error) {
	opts, err := kitexsuite.Server(kitexsuite.ServerConfig{Address: cfg.listen, ExitWait: cfg.exitWait, Logger: logger})
	if err != nil {
		return nil, fmt.Errorf("configure kitex server: %w", err)
	}
	svr := server.NewServer(opts...)
	if err := infoservice.RegisterService(svr, infoH); err != nil {
		return nil, fmt.Errorf("register InfoService: %w", err)
	}
	if res != nil && res.handler != nil {
		if err := resourceservice.RegisterService(svr, res.handler); err != nil {
			return nil, fmt.Errorf("register ResourceService: %w", err)
		}
	}
	return svr, nil
}
