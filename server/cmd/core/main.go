// Command core runs the core backend process: every domain's Kitex service in one process (S9, S21).
package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"os"
	"slices"
	"sync"
	"time"

	"github.com/cloudwego/kitex/server"

	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/cloudsandbox/v1/cloudsandboxservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/conversation/v1/conversationservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/info/v1/infoservice"
	"github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/resource/v1/resourceservice"
	convconsumer "github.com/chovy-ai/batonai/server/internal/core/consumer/conversation"
	sbconsumer "github.com/chovy-ai/batonai/server/internal/core/consumer/sandbox"
	"github.com/chovy-ai/batonai/server/internal/core/flow"
	convhandler "github.com/chovy-ai/batonai/server/internal/core/handler/conversation"
	infohandler "github.com/chovy-ai/batonai/server/internal/core/handler/info"
	resourcehandler "github.com/chovy-ai/batonai/server/internal/core/handler/resource"
	sandboxhandler "github.com/chovy-ai/batonai/server/internal/core/handler/sandbox"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info"
	"github.com/chovy-ai/batonai/server/internal/core/modules/resource"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox"
	"github.com/chovy-ai/batonai/server/internal/framework/kitexsuite"
	"github.com/chovy-ai/batonai/server/internal/framework/principal"
	"github.com/chovy-ai/batonai/server/internal/infra/blob"
	"github.com/chovy-ai/batonai/server/internal/infra/blob/blobimpl"
	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
	"github.com/chovy-ai/batonai/server/internal/infra/outbox/outboximpl"
	"github.com/chovy-ai/batonai/server/internal/infra/redis"
	"github.com/chovy-ai/batonai/server/internal/infra/redis/redisimpl"
	"github.com/chovy-ai/batonai/server/internal/infra/store"
	"github.com/chovy-ai/batonai/server/internal/infra/store/storeimpl"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

const startupTimeout = 15 * time.Second

type domainBundle struct {
	resource     *resourcehandler.Handler
	sandbox      *sandboxhandler.Handler
	conversation *convhandler.Handler
	startBG      func(ctx context.Context)
	close        func()
}

type application struct {
	server  server.Server
	logger  *slog.Logger
	startBG func(ctx context.Context)
	close   func()
}

func newApplication(svr server.Server, logger *slog.Logger, dom *domainBundle) *application {
	closeFn := func() {}
	startBG := func(context.Context) {}
	if dom != nil {
		if dom.close != nil {
			closeFn = dom.close
		}
		if dom.startBG != nil {
			startBG = dom.startBG
		}
	}
	return &application{server: svr, logger: logger, startBG: startBG, close: closeFn}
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

	bgCtx, bgCancel := context.WithCancel(context.Background())
	defer bgCancel()
	app.startBG(bgCtx)

	app.logger.Info("listening", "address", cfg.listen, "version", buildinfo.Version)
	if err := app.server.Run(); err != nil {
		app.logger.Error("serve failed", "error", err)
		return 1
	}
	return 0
}

type principalTokenSigner struct {
	signer *principal.Signer
}

// SignSandboxToken signs a permanent sandbox token: no expiry (architecture §9.11.10).
func (s principalTokenSigner) SignSandboxToken(workspaceID, sandboxID string) (string, error) {
	token, err := s.signer.Sign(&principal.Principal{
		Kind:        principal.KindSandbox,
		WorkspaceID: workspaceID,
		SandboxID:   sandboxID,
	})
	if err != nil {
		return "", fmt.Errorf("sign sandbox principal token: %w", err)
	}
	return token, nil
}

func newOptionalDomains(ctx context.Context, cfg *config, logger *slog.Logger) (*domainBundle, error) {
	if cfg.databaseURL == "" {
		logger.Warn("database-backed services disabled: DATABASE_URL is not configured")
		return &domainBundle{close: func() {}}, nil
	}
	st, rdb, closers, err := openCoreInfra(ctx, cfg, logger)
	if err != nil {
		return nil, err
	}
	var resHandler *resourcehandler.Handler
	if cfg.cosConfigured() {
		resHandler, err = buildResourceHandler(cfg, st)
		if err != nil {
			runClosers(closers)
			return nil, err
		}
	} else {
		logger.Warn("resource service disabled: COS_* is not configured")
	}
	authSecret := resolveAuthSecret(cfg, logger)
	ob := outboximpl.New(st.Pool(), logger, outboximpl.Options{})
	sbSvc, err := buildSandboxService(cfg, st, ob, authSecret)
	if err != nil {
		runClosers(closers)
		return nil, err
	}
	convSvc := conversation.New(&conversation.Deps{
		Store:  st,
		Redis:  rdb,
		Outbox: ob,
		Logger: logger,
	})
	flows := flow.New(convSvc, sbSvc)
	consumer := convconsumer.New(convSvc, flows, logger)
	consumer.Register(func(topic string, handler convconsumer.TopicHandler) {
		ob.Register(topic, func(ctx context.Context, ev outbox.Event) error {
			return handler(ctx, ev.Payload)
		})
	})
	sbconsumer.New(flows).Register(func(topic string, handler sbconsumer.TopicHandler) {
		ob.Register(topic, func(ctx context.Context, ev outbox.Event) error {
			return handler(ctx, ev.Payload)
		})
	})

	var bgWG sync.WaitGroup
	return &domainBundle{
		resource:     resHandler,
		sandbox:      sandboxhandler.New(sbSvc, flows),
		conversation: convhandler.New(convSvc, flows),
		startBG: func(bgCtx context.Context) {
			bgWG.Add(2)
			go func() {
				defer bgWG.Done()
				if runErr := ob.Run(bgCtx); runErr != nil {
					logger.Warn("outbox poller exited", "error", runErr)
				}
			}()
			go func() {
				defer bgWG.Done()
				if runErr := consumer.RunMaintenance(bgCtx); runErr != nil {
					logger.Warn("conversation maintenance exited", "error", runErr)
				}
			}()
		},
		close: func() {
			bgWG.Wait()
			runClosers(closers)
		},
	}, nil
}

func openCoreInfra(ctx context.Context, cfg *config, logger *slog.Logger) (store.Service, redis.Service, []func(), error) {
	st, err := storeimpl.Open(ctx, store.Config{DSN: cfg.databaseURL})
	if err != nil {
		return nil, nil, nil, fmt.Errorf("open postgres store: %w", err)
	}
	closers := []func(){st.Close}
	var rdb redis.Service
	if cfg.redisURL != "" {
		rClient, rErr := redisimpl.New(redis.Config{URL: cfg.redisURL})
		if rErr != nil {
			runClosers(closers)
			return nil, nil, nil, fmt.Errorf("configure redis: %w", rErr)
		}
		rdb = rClient
		closers = append(closers, func() {
			if cErr := rClient.Close(); cErr != nil {
				logger.Warn("close redis failed", "error", cErr)
			}
		})
	}
	return st, rdb, closers, nil
}

func buildResourceHandler(cfg *config, st store.Service) (*resourcehandler.Handler, error) {
	cos, err := newBlob(cfg)
	if err != nil {
		return nil, err
	}
	return resourcehandler.New(resource.New(&resource.Deps{Store: st, Blob: cos})), nil
}

func buildSandboxService(cfg *config, st store.Service, ob outbox.Writer, authSecret string) (sandbox.Service, error) {
	sbSvc, err := sandbox.New(&sandbox.Deps{
		Outbox: ob,
		Store:  st,
		Signer: principalTokenSigner{signer: principal.NewSigner(authSecret)},
		Config: sandbox.Config{
			ServerPublicURL:        cfg.serverPublicURL,
			Agent37BaseURL:         cfg.agent37BaseURL,
			Agent37APIKey:          cfg.agent37APIKey,
			Agent37TemplateName:    cfg.agent37TemplateName,
			SandboxTemplatesDir:    cfg.sandboxTemplatesDir,
			SandboxTemplatesJSON:   cfg.sandboxTemplatesJSON,
			SandboxDefaultTemplate: cfg.sandboxDefaultTemplate,
		},
	})
	if err != nil {
		return nil, fmt.Errorf("configure sandbox module: %w", err)
	}
	return sbSvc, nil
}

func resolveAuthSecret(cfg *config, logger *slog.Logger) string {
	authSecret := cfg.authSecret
	if authSecret == "" {
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			panic("crypto/rand unavailable: " + err.Error())
		}
		authSecret = hex.EncodeToString(buf)
		logger.Warn("BATONAI_AUTH_SECRET not set; using ephemeral per-process signing key")
	}
	return authSecret
}

func runClosers(closers []func()) {
	for _, fn := range slices.Backward(closers) {
		fn()
	}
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

func newServer(
	cfg *config,
	logger *slog.Logger,
	infoH *infohandler.Handler,
	dom *domainBundle,
) (server.Server, error) {
	opts, err := kitexsuite.Server(kitexsuite.ServerConfig{Address: cfg.listen, ExitWait: cfg.exitWait, Logger: logger})
	if err != nil {
		return nil, fmt.Errorf("configure kitex server: %w", err)
	}
	svr := server.NewServer(opts...)
	if err := infoservice.RegisterService(svr, infoH); err != nil {
		return nil, fmt.Errorf("register InfoService: %w", err)
	}
	if dom == nil {
		return svr, nil
	}
	if dom.resource != nil {
		if err := resourceservice.RegisterService(svr, dom.resource); err != nil {
			return nil, fmt.Errorf("register ResourceService: %w", err)
		}
	}
	if dom.sandbox != nil {
		if err := cloudsandboxservice.RegisterService(svr, dom.sandbox); err != nil {
			return nil, fmt.Errorf("register CloudSandboxService: %w", err)
		}
	}
	if dom.conversation != nil {
		if err := conversationservice.RegisterService(svr, dom.conversation); err != nil {
			return nil, fmt.Errorf("register ConversationService: %w", err)
		}
	}
	return svr, nil
}
