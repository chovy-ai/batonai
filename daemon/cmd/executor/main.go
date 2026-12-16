// Command executor runs the stateless cloud coding-agent executor (docs/domains/cloud-agent-design.md §5.1).
// It wires only infra/process, infra/agentrun, infra/providers, infra/providerauth, infra/executor,
// and the local loopback Connect HTTPS server — zero business modules and zero SQLite store (C15).
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"sync"
	"syscall"

	"gopkg.in/natefinch/lumberjack.v2"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/bootstrap"
	gwexec "github.com/chovy-ai/batonai/daemon/internal/gateway/executor"
	"github.com/chovy-ai/batonai/daemon/internal/gateway/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/executor"
	"github.com/chovy-ai/batonai/daemon/internal/infra/executor/executorimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providerauth/providerauthimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

type application struct {
	bootstrap *bootstrap.Application
	server    httpserver.Server
	instance  executor.Instance
	logger    *slog.Logger
}

func main() { os.Exit(run()) }

func run() int {
	// First, before anything else can be observed: in a cloud sandbox this process runs as the
	// same user as the agents it starts, which must not reach into it (protect.go).
	if err := protectProcess(); err != nil {
		return startupFatal(handshake.RuntimeUnrecoverable, fmt.Errorf("protect executor process: %w", err))
	}
	if len(os.Args) == 4 && os.Args[1] == processimpl.SupervisorCommand {
		return runSupervisor(os.Args[2], os.Args[3])
	}
	return runExecutor()
}

func runExecutor() int {
	flags, err := config.ParseFlags(os.Args[1:])
	token := os.Getenv("BATONAI_EXECUTOR_TOKEN")
	if token == "" {
		token = os.Getenv("BATONAI_DAEMON_TOKEN")
	}
	if err != nil {
		return startupFatal(handshake.ConfigInvalid, err)
	}
	if flags.Version {
		fmt.Println(buildinfo.Version)
		return 0
	}
	if token == "" {
		return startupFatal(handshake.ConfigInvalid, errors.New("BATONAI_EXECUTOR_TOKEN or BATONAI_DAEMON_TOKEN is required"))
	}
	paths, err := home.Resolve(os.Getenv("BATONAI_HOME"), buildinfo.Channel)
	if err != nil {
		return startupFatal(handshake.HomeUnavailable, err)
	}
	if err := paths.EnsureRuntime(); err != nil {
		return startupFatal(handshake.HomeUnavailable, err)
	}
	data, err := readConfig(paths)
	if err != nil {
		return startupFatal(handshake.HomeUnavailable, err)
	}
	cfg, err := config.Resolve(flags, token, paths.TLS(), data)
	if err != nil {
		return startupFatal(handshake.ConfigInvalid, err)
	}
	logger, closeLog := configureLogging(paths, cfg)
	defer func() {
		if err := closeLog(); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}()
	app, err := assembleExecutor(cfg, paths, logger)
	if err != nil {
		logger.With("module", "executor").Error("assemble executor failed", "error", err)
		return writeFatal(handshake.RuntimeUnrecoverable, err)
	}
	return runApplication(app, cfg.ExitOnStdinEOF())
}

func assembleExecutor(cfg config.Values, paths home.Paths, logger *slog.Logger) (*application, error) {
	clk := clock.System{}
	ids := idgen.UUIDv7{}
	tracer := trace.New()

	processes := processimpl.New(paths, ids, tracer, logger)
	adapters, err := provideAdapters(cfg, paths, processes, clk, ids, logger)
	if err != nil {
		return nil, fmt.Errorf("build provider adapters: %w", err)
	}
	agents := agentrunimpl.NewManager(cfg, adapters, clk, ids, logger)
	authSvc := providerauthimpl.New(processes, clk, ids, logger, providerauthimpl.Options{})
	execSvc, err := executorimpl.New(agents, authSvc, clk, ids, logger, executorimpl.Options{})
	if err != nil {
		return nil, fmt.Errorf("build executor service: %w", err)
	}

	handler := gwexec.New(execSvc, authSvc)
	routes := &server.Routes{
		Connect: handler.Routes(),
		Stream:  http.NotFoundHandler(),
	}
	httpHandler := server.New(cfg, routes, clk, ids, tracer, logger)
	listener := httpserverimpl.New(cfg, logger)
	listener.SetHandler(httpHandler)

	units := []lifecycle.Unit{
		{Name: "process", Service: processes},
		{Name: "agentrun", Service: agents},
		{Name: "httpserver", Service: listener},
	}
	boot := bootstrap.New(units, clk, logger)
	return &application{
		bootstrap: boot,
		server:    listener,
		instance:  execSvc.Instance(),
		logger:    logger.With("module", "executor", "instance_id", execSvc.Instance().ID),
	}, nil
}

func runSupervisor(runDir, logDir string) int {
	signal.Ignore(syscall.SIGPIPE)
	logger, closeLog := supervisorLogging(logDir)
	defer func() {
		if err := closeLog(); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}()
	rights := os.NewFile(3, "process-rights")
	if err := processimpl.Supervise(context.Background(), clock.System{}, runDir, os.Stdin, os.Stdout, rights, logger); err != nil {
		logger.Error("process supervisor failed", "error", err)
		return 1
	}
	return 0
}

func runApplication(app *application, exitOnEOF bool) int {
	ctx, force, closeSignals := processContext(exitOnEOF, app.logger)
	defer closeSignals()
	err := app.bootstrap.Run(ctx, force, app.writeReady)
	cause := err
	if exit, ok := errors.AsType[*lifecycle.ExitError](err); ok {
		cause = exit.Cause
	}
	if cause == nil {
		return 0
	}
	app.logger.Error("executor stopped with an error", "error", cause)
	return writeFatal(exitReason(cause), cause)
}

func (a *application) writeReady() error {
	fingerprint, pem := a.server.Certificate()
	message := handshake.Ready{
		Event:      handshake.ReadyEvent,
		Port:       int(a.server.Addr().Port()),
		Version:    buildinfo.Version,
		PID:        os.Getpid(),
		CertSHA256: fingerprint,
		CertPEM:    pem,
		InstanceID: a.instance.ID,
		StartedAt:  a.instance.StartedAt.UnixMilli(),
	}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		return fmt.Errorf("write ready handshake: %w", err)
	}
	return nil
}

func readConfig(paths home.Paths) ([]byte, error) {
	root, err := os.OpenRoot(paths.Root)
	if err != nil {
		return nil, fmt.Errorf("open executor home: %w", err)
	}
	data, readErr := root.ReadFile("daemon.json")
	closeErr := root.Close()
	if readErr != nil && !errors.Is(readErr, os.ErrNotExist) || closeErr != nil {
		return nil, fmt.Errorf("read executor settings: %w", errors.Join(readErr, closeErr))
	}
	return data, nil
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
				logger.Warn("read executor stdin failed", "error", err)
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

func startupFatal(reason handshake.Reason, cause error) int {
	fmt.Fprintln(os.Stderr, cause)
	return writeFatal(reason, cause)
}

func writeFatal(reason handshake.Reason, cause error) int {
	message := handshake.Fatal{Event: handshake.FatalEvent, Reason: reason, Msg: cause.Error()}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		fmt.Fprintf(os.Stderr, "write fatal handshake: %v\n", err)
	}
	return reason.ExitCode()
}

type fallbackLog struct {
	primary  io.Writer
	fallback io.Writer
	reported sync.Once
}

func (w *fallbackLog) Write(p []byte) (int, error) {
	_, err := w.primary.Write(p)
	if err == nil {
		return len(p), nil
	}
	var reportErr error
	w.reported.Do(func() {
		_, reportErr = fmt.Fprintf(w.fallback, "executor log write failed: %v\n", err)
	})
	n, fallbackErr := w.fallback.Write(p)
	return n, errors.Join(reportErr, fallbackErr)
}

func configureLogging(paths home.Paths, cfg *config.Config) (*slog.Logger, func() error) {
	file := &lumberjack.Logger{
		Filename:   filepath.Join(paths.Logs(), "executor.jsonl"),
		MaxSize:    cfg.Log.MaxSizeMB,
		MaxBackups: cfg.Log.MaxFiles - 1,
	}
	writer := &fallbackLog{primary: file, fallback: os.Stderr}
	logger := slog.New(trace.WithContext(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: cfg.LogLevel()})))
	return logger, file.Close
}

func supervisorLogging(dir string) (*slog.Logger, func() error) {
	file := &lumberjack.Logger{
		Filename:   filepath.Join(dir, "supervisor.jsonl"),
		MaxSize:    config.DefaultLogMaxSizeMB,
		MaxBackups: config.DefaultLogMaxFiles - 1,
	}
	writer := &fallbackLog{primary: file, fallback: os.Stderr}
	return slog.New(trace.WithContext(slog.NewJSONHandler(writer, nil))).With("module", "supervisor"), file.Close
}
