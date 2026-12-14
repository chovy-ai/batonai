// Command gateway runs the Hertz gateway: the only public entry, forwarding to backend Kitex services.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/cloudsandbox/v1/cloudsandboxservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/conversation/v1/conversationservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	"github.com/chovy-ai/batonai/server/internal/framework/hertzsuite"
	"github.com/chovy-ai/batonai/server/internal/framework/kitexsuite"
	"github.com/chovy-ai/batonai/server/internal/framework/principal"
	"github.com/chovy-ai/batonai/server/internal/gateway/push"
	"github.com/chovy-ai/batonai/server/internal/gateway/route"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
	"github.com/chovy-ai/batonai/server/internal/infra/redis/redisimpl"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

type application struct {
	server *hertzsuite.Server
	logger *slog.Logger
	close  func()
}

func newApplication(s *hertzsuite.Server, logger *slog.Logger, clients *route.Clients) *application {
	closeFn := func() {}
	if clients != nil && clients.Close != nil {
		closeFn = clients.Close
	}
	return &application{server: s, logger: logger, close: closeFn}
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
	defer app.close()
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	app.logger.Info("listening", "address", cfg.listen, "core", cfg.coreAddress, "version", buildinfo.Version)
	if err := app.server.Serve(ctx); err != nil {
		app.logger.Error("serve failed", "error", err)
		return 1
	}
	return 0
}

func newServer(cfg *config, logger *slog.Logger, clients *route.Clients) *hertzsuite.Server {
	var authCfg *hertzsuite.AuthConfig
	if cfg.authSecret != "" {
		signer := principal.NewSigner(cfg.authSecret)
		authCfg = &hertzsuite.AuthConfig{
			Verifier: func(token string) (principal.Principal, error) {
				return signer.Verify(token, time.Now().UTC())
			},
			PublicPaths: []string{"/v1/info"},
		}
	}
	s := hertzsuite.New(hertzsuite.Config{
		Address: cfg.listen, MaxBodyBytes: cfg.maxBodyBytes, RequestTimeout: cfg.requestTimeout,
		ExitWait: cfg.exitWait, Auth: authCfg, Logger: logger,
	})
	route.Register(s, clients)
	return s
}

func newClients(cfg *config, logger *slog.Logger) (*route.Clients, error) {
	opts, err := kitexsuite.Client(kitexsuite.ClientConfig{
		Address: cfg.coreAddress, Timeout: cfg.requestTimeout, ServiceName: "gateway",
	})
	if err != nil {
		return nil, fmt.Errorf("configure core client: %w", err)
	}
	infoCli, err := infoservice.NewClient("core", opts...)
	if err != nil {
		return nil, fmt.Errorf("create InfoService client: %w", err)
	}
	resCli, err := resourceservice.NewClient("core", opts...)
	if err != nil {
		return nil, fmt.Errorf("create ResourceService client: %w", err)
	}
	sbCli, err := cloudsandboxservice.NewClient("core", opts...)
	if err != nil {
		return nil, fmt.Errorf("create CloudSandboxService client: %w", err)
	}
	convCli, err := conversationservice.NewClient("core", opts...)
	if err != nil {
		return nil, fmt.Errorf("create ConversationService client: %w", err)
	}
	var pushSub hertzsuite.PushSubscriber
	closeFn := func() {}
	if cfg.redisURL != "" {
		rdb, rErr := redisimpl.New(redis.Config{URL: cfg.redisURL})
		if rErr != nil {
			return nil, fmt.Errorf("configure gateway redis: %w", rErr)
		}
		pushSub = push.NewSubscriber(rdb, logger)
		closeFn = func() {
			if cErr := rdb.Close(); cErr != nil {
				logger.Warn("close gateway redis failed", "error", cErr)
			}
		}
	}
	return &route.Clients{
		Info:         infoCli,
		Resource:     resCli,
		Sandbox:      sbCli,
		Conversation: convCli,
		Push:         pushSub,
		Close:        closeFn,
	}, nil
}
