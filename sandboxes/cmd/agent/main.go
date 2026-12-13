// Command agent runs the BatonAI agent sandbox process inside a cloud sandbox.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/agentimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess/daemonprocessimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy/daemonproxyimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver"
	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry/registryimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime/runtimeimpl"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

func main() { os.Exit(run(os.Args[1:], os.Getenv)) }

func run(args []string, getenv func(string) string) int {
	flags := flag.NewFlagSet("agent", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	var (
		showVersion bool
		daemonBin   string
		idleGrace   time.Duration
		logLevel    string
	)
	flags.BoolVar(&showVersion, "version", false, "print build version")
	flags.StringVar(&daemonBin, "daemon-bin", "", "override daemon binary path")
	flags.DurationVar(&idleGrace, "idle-grace", agentimpl.DefaultNormalIdleGrace, "normal idle wait duration")
	flags.StringVar(&logLevel, "log-level", "info", "log level (debug, info, warn, error)")
	if err := flags.Parse(args); err != nil {
		return writeFatal(handshake.ConfigInvalid, fmt.Errorf("parse flags: %w", err))
	}
	if showVersion {
		fmt.Println(buildinfo.Version)
		return 0
	}

	cfg, err := runtime.ParseConfig(getenv)
	if err != nil {
		return writeFatal(handshake.ConfigInvalid, err)
	}
	if daemonBin == "" {
		daemonBin = strings.TrimSpace(getenv("BATONAI_DAEMON_BIN"))
	}
	resolvedDaemon, err := resolveDaemonBinary(daemonBin)
	if err != nil {
		return writeFatal(handshake.ConfigInvalid, err)
	}

	logger, closeLog, err := configureLogging(cfg.HomeDir, parseLogLevel(logLevel))
	if err != nil {
		return writeFatal(handshake.HomeUnavailable, err)
	}
	defer func() {
		if closeErr := closeLog(); closeErr != nil {
			fmt.Fprintln(os.Stderr, closeErr)
		}
	}()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	runner := assembleAgentSandbox(&cfg, resolvedDaemon, idleGrace, logger)
	if err := runner.Run(ctx); err != nil {
		reason := handshake.RuntimeUnrecoverable
		var procErr *handshake.ProcessError
		if errors.As(err, &procErr) && procErr.Reason != "" {
			reason = procErr.Reason
		}
		logger.Error("agent sandbox exited with error", "reason", reason, "error", err)
		return writeFatal(reason, err)
	}
	return 0
}

func assembleAgentSandbox(
	cfg *runtime.Config,
	daemonBinary string,
	idleGrace time.Duration,
	logger *slog.Logger,
) *runtimeimpl.Runner {
	var (
		mu      sync.RWMutex
		kindRef *agentimpl.Kind
		runRef  *runtimeimpl.Runner
	)

	procMgr := daemonprocessimpl.New(&daemonprocessimpl.Options{
		Binary:          daemonBinary,
		SandboxHome:     cfg.HomeDir,
		ExpectedVersion: buildinfo.Version,
		Callbacks: daemonprocess.Callbacks{
			OnReady: func(inst *daemonprocess.Instance) {
				mu.RLock()
				k := kindRef
				mu.RUnlock()
				if k != nil {
					k.OnDaemonReady(inst)
				}
			},
			OnExit: func(reason string, willRestart bool) {
				mu.RLock()
				k := kindRef
				mu.RUnlock()
				if k != nil {
					k.OnDaemonExit(reason, willRestart)
				}
			},
		},
	}, logger)

	proxy := daemonproxyimpl.New(procMgr, func(act daemonproxy.Activity) {
		mu.RLock()
		k := kindRef
		mu.RUnlock()
		if k != nil {
			k.OnProxyActivity(act)
		}
	}, logger)

	reportClient := daemonproxyimpl.NewReportClient(nil, cfg.ServerURL, cfg.SandboxToken)
	nativeBridge := daemonproxyimpl.NewNativeBridge(procMgr, reportClient, func() string {
		mu.RLock()
		r := runRef
		mu.RUnlock()
		if r == nil {
			return ""
		}
		return r.SandboxID()
	}, logger)

	kind := agentimpl.New(agentimpl.Options{
		Process:         procMgr,
		Proxy:           proxy,
		Native:          nativeBridge,
		NormalIdleGrace: idleGrace,
		BackgroundGrace: cfg.BackgroundGrace,
	}, logger)

	regClient := registryimpl.New(nil, cfg.ServerURL, cfg.SandboxToken)
	serverFactory := func(controller httpserver.Controller, routes []runtime.Route) httpserver.Server {
		return httpserverimpl.New(cfg.ListenAddr, cfg.ControlKey, controller, routes, logger)
	}

	runner := runtimeimpl.New(kind, regClient, serverFactory, logger, runtimeimpl.Options{
		Version: buildinfo.Version,
	})

	mu.Lock()
	kindRef = kind
	runRef = runner
	mu.Unlock()
	kind.SetStatusNotifier(runner.NotifyStatusChange)

	return runner
}

func resolveDaemonBinary(explicit string) (string, error) {
	if explicit != "" {
		if _, err := os.Stat(explicit); err != nil {
			return "", fmt.Errorf("daemon binary %s: %w", explicit, err)
		}
		return explicit, nil
	}
	if exe, err := os.Executable(); err == nil {
		sibling := filepath.Join(filepath.Dir(exe), "daemon")
		if _, statErr := os.Stat(sibling); statErr == nil {
			return sibling, nil
		}
	}
	found, err := exec.LookPath("daemon")
	if err != nil {
		return "", fmt.Errorf("locate daemon binary (set --daemon-bin or BATONAI_DAEMON_BIN): %w", err)
	}
	return found, nil
}

func configureLogging(sandboxHome string, level slog.Level) (*slog.Logger, func() error, error) {
	logDir := filepath.Join(sandboxHome, "sandbox")
	if err := os.MkdirAll(logDir, 0o750); err != nil {
		return nil, nil, fmt.Errorf("create sandbox log directory: %w", err)
	}
	logPath := filepath.Join(logDir, "agent.jsonl")
	//nolint:gosec // Fixed log filename under the configured BATONAI_SANDBOX_HOME/sandbox directory.
	file, err := os.OpenFile(logPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		return nil, nil, fmt.Errorf("open sandbox log file: %w", err)
	}
	writer := io.MultiWriter(os.Stdout, file)
	logger := slog.New(slog.NewJSONHandler(writer, &slog.HandlerOptions{Level: level}))
	return logger, file.Close, nil
}

func parseLogLevel(raw string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

func writeFatal(reason handshake.Reason, cause error) int {
	fmt.Fprintln(os.Stderr, cause)
	line := handshake.Fatal{
		Event:  handshake.FatalEvent,
		Reason: reason,
		Msg:    cause.Error(),
	}
	if err := json.NewEncoder(os.Stdout).Encode(line); err != nil {
		fmt.Fprintf(os.Stderr, "write fatal handshake: %v\n", err)
	}
	return reason.ExitCode()
}
