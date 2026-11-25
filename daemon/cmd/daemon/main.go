// Command daemon runs the BatonAI daemon HTTPS and WebSocket services.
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
	"syscall"

	"github.com/chovy-ai/batonai/daemon/internal/gateway/bootstrap"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	modagentconv "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation"
	modissue "github.com/chovy-ai/batonai/daemon/internal/modules/issue"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

type application struct {
	bootstrap *bootstrap.Application
	server    httpserver.Server
	logger    *slog.Logger
}

func newApplication(lifecycle *bootstrap.Application, server *httpserverimpl.Server, routes http.Handler, logger *slog.Logger) *application {
	server.SetHandler(routes)
	return &application{bootstrap: lifecycle, server: server, logger: logger.With("module", "daemon")}
}

func main() { os.Exit(run()) }

func run() int {
	if len(os.Args) == 4 && os.Args[1] == processimpl.SupervisorCommand {
		return runSupervisor(os.Args[2], os.Args[3])
	}
	if len(os.Args) == 3 && os.Args[1] == "mcp" && os.Args[2] == "memory" {
		return runMemoryMCP()
	}
	if len(os.Args) == 3 && os.Args[1] == "mcp" && os.Args[2] == "delegation" {
		return runDelegationMCP()
	}
	if len(os.Args) == 3 && os.Args[1] == "mcp" && os.Args[2] == "issue" {
		return runIssueMCP()
	}
	return runDaemon()
}

func runDaemon() int {
	flags, err := config.ParseFlags(os.Args[1:])
	token := os.Getenv("BATONAI_DAEMON_TOKEN")
	if err != nil {
		return startupFatal(handshake.ConfigInvalid, err)
	}
	if flags.Version {
		fmt.Println(buildinfo.Version)
		return 0
	}
	if token == "" {
		return startupFatal(handshake.ConfigInvalid, errors.New("BATONAI_DAEMON_TOKEN is required"))
	}
	paths, err := home.Resolve(os.Getenv("BATONAI_HOME"), buildinfo.Channel)
	if err != nil {
		return startupFatal(handshake.HomeUnavailable, err)
	}
	release, err := paths.Lock()
	if err != nil {
		if errors.Is(err, home.ErrLocked) {
			return startupFatal(handshake.HomeLocked, err)
		}
		return startupFatal(handshake.HomeUnavailable, err)
	}
	var unfinished bool
	defer func() {
		if unfinished {
			return
		}
		if err := release(); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}()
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
		if unfinished {
			return
		}
		if err := closeLog(); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}()
	logStartup(logger.With("module", "daemon"), paths, cfg)
	executable, err := os.Executable()
	if err != nil {
		return writeFatal(handshake.RuntimeUnrecoverable, fmt.Errorf("find daemon executable: %w", err))
	}
	app, cleanup, err := initApp(cfg, paths, logger, executable)
	if err != nil {
		logger.With("module", "daemon").Error("assemble daemon failed", "error", err)
		return writeFatal(handshake.RuntimeUnrecoverable, err)
	}
	code, incomplete := runApplication(app, cleanup, cfg.ExitOnStdinEOF())
	unfinished = incomplete
	return code
}

// runSupervisor is the hidden child-process supervisor. It logs to <home>/logs/supervisor.jsonl and
// ignores SIGPIPE so that replies written after the daemon died fail with EPIPE instead of killing
// the supervisor before it has terminated the remaining process groups (architecture §9.3.9).
func runSupervisor(runDir, logDir string) int {
	signal.Ignore(syscall.SIGPIPE)
	logger, closeLog := supervisorLogging(logDir)
	defer func() {
		if err := closeLog(); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	}()
	// Descriptor 3 is the rights socket that carries child stdio (processimpl.Manager.launch).
	rights := os.NewFile(3, "process-rights")
	if err := processimpl.Supervise(context.Background(), clock.System{}, runDir, os.Stdin, os.Stdout, rights, logger); err != nil {
		logger.Error("process supervisor failed", "error", err)
		return 1
	}
	return 0
}

func runApplication(app *application, cleanup func(), exitOnEOF bool) (code int, unfinished bool) {
	ctx, force, closeSignals := processContext(exitOnEOF, app.logger)
	defer closeSignals()
	err := app.bootstrap.Run(ctx, force, app.writeReady)
	var exit *lifecycle.ExitError
	cause := err
	if errors.As(err, &exit) {
		unfinished = len(exit.Unfinished) != 0 || exit.Forced
		cause = exit.Cause
	}
	if unfinished {
		app.logger.Error("lifecycle did not finish", "units", exit.Unfinished, "forced", exit.Forced)
	} else {
		cleanup()
	}
	if cause == nil {
		return 0, unfinished
	}
	app.logger.Error("daemon stopped with an error", "error", cause)
	return writeFatal(exitReason(cause), cause), unfinished
}

func readConfig(paths home.Paths) ([]byte, error) {
	root, err := os.OpenRoot(paths.Root)
	if err != nil {
		return nil, fmt.Errorf("open daemon home: %w", err)
	}
	data, readErr := root.ReadFile("daemon.json")
	closeErr := root.Close()
	if readErr != nil && !errors.Is(readErr, os.ErrNotExist) || closeErr != nil {
		return nil, fmt.Errorf("read daemon settings: %w", errors.Join(readErr, closeErr))
	}
	return data, nil
}

func logStartup(logger *slog.Logger, paths home.Paths, cfg *config.Config) {
	logger.Info("daemon starting", "home", paths.Root, "channel", buildinfo.Channel)
	logger.Debug("resolved log level", "source", cfg.LevelSource)
	for _, field := range cfg.UnknownFields {
		logger.Warn("ignoring unknown daemon.json field", "field", field)
	}
	if cfg.Dev != nil && buildinfo.Channel == "release" {
		logger.Warn("ignoring dev settings in a release build")
	}
	if local, err := paths.IsLocal(); err != nil {
		logger.Warn("could not identify daemon filesystem", "error", err)
	} else if !local {
		logger.Warn("daemon home is on a nonlocal filesystem", "home", paths.Root)
	}
}

func startupFatal(reason handshake.Reason, cause error) int {
	fmt.Fprintln(os.Stderr, cause)
	return writeFatal(reason, cause)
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
		Event: handshake.ReadyEvent, Port: int(a.server.Addr().Port()), Version: buildinfo.Version,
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
	message := handshake.Fatal{Event: handshake.FatalEvent, Reason: reason, Msg: cause.Error()}
	if err := json.NewEncoder(os.Stdout).Encode(message); err != nil {
		fmt.Fprintf(os.Stderr, "write fatal handshake: %v\n", err)
	}
	return reason.ExitCode()
}

func runMemoryMCP() int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg := modagent.MemoryMCPConfig{
		Endpoint: os.Getenv("BATONAI_ENDPOINT"), Fingerprint: os.Getenv("BATONAI_CERT_SHA256"),
		SessionID: os.Getenv("BATONAI_AGENT_SESSION"), Token: os.Getenv("BATONAI_TOKEN"),
	}
	if err := modagent.RunMemoryMCP(ctx, cfg); err != nil && ctx.Err() == nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func runDelegationMCP() int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg := modagentconv.DelegationMCPConfig{
		Endpoint: os.Getenv("BATONAI_ENDPOINT"), Fingerprint: os.Getenv("BATONAI_CERT_SHA256"),
		ConversationID: os.Getenv("BATONAI_CONVERSATION"), Token: os.Getenv("BATONAI_TOKEN"),
	}
	if err := modagentconv.RunDelegationMCP(ctx, cfg); err != nil && ctx.Err() == nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}

func runIssueMCP() int {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cfg := modissue.MCPConfig{
		Endpoint:    os.Getenv("BATONAI_ENDPOINT"),
		Fingerprint: os.Getenv("BATONAI_CERT_SHA256"),
		IssueID:     os.Getenv("BATONAI_ISSUE_ID"),
		SessionID:   os.Getenv("BATONAI_ISSUE_SESSION"),
		Token:       os.Getenv("BATONAI_ISSUE_TOKEN"),
	}
	if err := modissue.RunIssueMCP(ctx, &cfg); err != nil && ctx.Err() == nil {
		fmt.Fprintln(os.Stderr, err)
		return 1
	}
	return 0
}
