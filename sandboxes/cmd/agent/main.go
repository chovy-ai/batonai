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
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue/commandqueueimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess/daemonprocessimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy/daemonproxyimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/eventreporter"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/eventreporter/eventreporterimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver"
	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver/httpserverimpl"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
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
		showVersion  bool
		executorBin  string
		daemonBin    string
		registryMode string
		idleGrace    time.Duration
		logLevel     string
	)
	flags.BoolVar(&showVersion, "version", false, "print build version")
	flags.StringVar(&executorBin, "executor-bin", "", "override executor binary path")
	flags.StringVar(&daemonBin, "daemon-bin", "", "override daemon binary path (legacy)")
	flags.StringVar(&registryMode, "registry-mode", "", "registry client mode: rest or connect")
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
	if executorBin == "" {
		executorBin = strings.TrimSpace(getenv("BATONAI_EXECUTOR_BIN"))
	}
	if daemonBin == "" {
		daemonBin = strings.TrimSpace(getenv("BATONAI_DAEMON_BIN"))
	}
	if registryMode == "" {
		registryMode = strings.TrimSpace(getenv("BATONAI_SANDBOX_REGISTRY_MODE"))
	}
	resolvedBin, executorMode, err := resolveRuntimeBinary(executorBin, daemonBin)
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

	runner, closeQueue, err := assembleAgentSandbox(ctx, &cfg, resolvedBin, executorMode, registryMode, idleGrace, logger)
	if err != nil {
		return writeFatal(handshake.HomeUnavailable, err)
	}
	defer closeQueue()
	if err := runner.Run(ctx); err != nil {
		reason := handshake.RuntimeUnrecoverable
		if procErr, ok := errors.AsType[*handshake.ProcessError](err); ok && procErr.Reason != "" {
			reason = procErr.Reason
		}
		logger.Error("agent sandbox exited with error", "reason", reason, "error", err)
		return writeFatal(reason, err)
	}
	return 0
}

func assembleAgentSandbox(
	ctx context.Context,
	cfg *runtime.Config,
	childBinary string,
	executorMode bool,
	registryMode string,
	idleGrace time.Duration,
	logger *slog.Logger,
) (*runtimeimpl.Runner, func(), error) {
	refs := &sandboxRefs{}
	procMgr := daemonprocessimpl.New(&daemonprocessimpl.Options{
		Binary:          childBinary,
		SandboxHome:     cfg.HomeDir,
		ExpectedVersion: buildinfo.Version,
		AlwaysRestart:   executorMode,
		Callbacks: daemonprocess.Callbacks{
			OnReady: func(inst *daemonprocess.Instance) {
				if k := refs.kind(); k != nil {
					k.OnDaemonReady(inst)
				}
			},
			OnExit: func(reason string, willRestart bool) {
				if k := refs.kind(); k != nil {
					k.OnDaemonExit(reason, willRestart)
				}
			},
		},
	}, logger)

	proxy := daemonproxyimpl.New(procMgr, func(act daemonproxy.Activity) {
		if k := refs.kind(); k != nil {
			k.OnProxyActivity(act)
		}
	}, logger)

	var queue *commandqueueimpl.Queue
	var reporter *eventreporterimpl.Reporter
	closeQueue := func() {}
	if executorMode {
		// The local command queue lives in the persistent sandbox home (C25).
		store, err := commandqueueimpl.OpenStore(ctx, filepath.Join(cfg.HomeDir, "sandbox", "commands.db"))
		if err != nil {
			return nil, nil, fmt.Errorf("open command queue: %w", err)
		}
		queue = commandqueueimpl.New(store,
			commandqueueimpl.NewServerClient(nil, cfg.ServerURL, cfg.SandboxToken),
			commandqueueimpl.NewExecutor(procMgr),
			commandqueueimpl.Options{}, logger)
		closeQueue = queue.Stop
		reporter = buildEventReporter(cfg, procMgr, refs, logger)
	}
	kind := buildAgentKind(cfg, procMgr, proxy, refs, queue, reporter, idleGrace, logger)
	regClient := buildRegistryClient(cfg, registryMode, executorMode)
	serverFactory := func(controller httpserver.Controller, routes []runtime.Route) httpserver.Server {
		return httpserverimpl.New(cfg.ListenAddr, cfg.ControlKey, controller, routes, logger)
	}
	diskID, err := runtimeimpl.EnsureDiskID(cfg.HomeDir)
	if err != nil {
		closeQueue()
		return nil, nil, fmt.Errorf("load disk id: %w", err)
	}
	runner := runtimeimpl.New(kind, regClient, serverFactory, logger, runtimeimpl.Options{
		Version: buildinfo.Version,
		DiskID:  diskID,
		OnRegistered: func(string) {
			if queue != nil {
				queue.MarkRegistered()
			}
			if reporter != nil {
				reporter.MarkRegistered()
			}
		},
	})
	refs.set(kind, runner)
	kind.SetStatusNotifier(runner.NotifyStatusChange)
	return runner, closeQueue, nil
}

type sandboxRefs struct {
	mu      sync.RWMutex
	kindRef *agentimpl.Kind
	runRef  *runtimeimpl.Runner
}

func (r *sandboxRefs) set(k *agentimpl.Kind, run *runtimeimpl.Runner) {
	r.mu.Lock()
	r.kindRef = k
	r.runRef = run
	r.mu.Unlock()
}

func (r *sandboxRefs) kind() *agentimpl.Kind {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.kindRef
}

func (r *sandboxRefs) sandboxID() string {
	r.mu.RLock()
	run := r.runRef
	r.mu.RUnlock()
	if run == nil {
		return ""
	}
	return run.SandboxID()
}

func buildEventReporter(
	cfg *runtime.Config,
	procMgr daemonprocess.Manager,
	refs *sandboxRefs,
	logger *slog.Logger,
) *eventreporterimpl.Reporter {
	return eventreporterimpl.New(procMgr, cfg.ServerURL, cfg.SandboxToken, eventreporterimpl.Options{
		WaitForRegistration: true,
		OnStatusFunc: func(st eventreporter.ExecutorStatus) {
			if k := refs.kind(); k != nil {
				k.OnExecutorStatus(st)
			}
		},
	}, logger)
}

func buildAgentKind(
	cfg *runtime.Config,
	procMgr daemonprocess.Manager,
	proxy daemonproxy.Proxy,
	refs *sandboxRefs,
	queue *commandqueueimpl.Queue,
	reporter eventreporter.Reporter,
	idleGrace time.Duration,
	logger *slog.Logger,
) *agentimpl.Kind {
	executorMode := queue != nil
	opts := agentimpl.Options{
		Process:         procMgr,
		Proxy:           proxy,
		ExecutorMode:    executorMode,
		NormalIdleGrace: idleGrace,
		BackgroundGrace: cfg.BackgroundGrace,
	}
	if executorMode {
		opts.Commands = queue
		opts.Reporter = reporter
	} else {
		reportClient := daemonproxyimpl.NewReportClient(nil, cfg.ServerURL, cfg.SandboxToken)
		opts.Native = daemonproxyimpl.NewNativeBridge(procMgr, reportClient, refs.sandboxID, logger)
	}
	return agentimpl.New(&opts, logger)
}

func buildRegistryClient(cfg *runtime.Config, registryMode string, executorMode bool) registry.Client {
	if useRESTRegistry(registryMode, executorMode) {
		return registryimpl.NewREST(nil, cfg.ServerURL, cfg.SandboxToken)
	}
	return registryimpl.New(nil, cfg.ServerURL, cfg.SandboxToken)
}

func useRESTRegistry(mode string, executorMode bool) bool {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "rest":
		return true
	case "connect":
		return false
	default:
		return executorMode
	}
}

func resolveRuntimeBinary(explicitExecutor, explicitDaemon string) (path string, executorMode bool, err error) {
	if explicitExecutor != "" {
		if _, statErr := os.Stat(explicitExecutor); statErr != nil {
			return "", false, fmt.Errorf("executor binary %s: %w", explicitExecutor, statErr)
		}
		return explicitExecutor, true, nil
	}
	if explicitDaemon != "" {
		if _, statErr := os.Stat(explicitDaemon); statErr != nil {
			return "", false, fmt.Errorf("daemon binary %s: %w", explicitDaemon, statErr)
		}
		return explicitDaemon, strings.HasSuffix(filepath.Base(explicitDaemon), "executor"), nil
	}
	if exe, exeErr := os.Executable(); exeErr == nil {
		dir := filepath.Dir(exe)
		if sibling := filepath.Join(dir, "executor"); fileExists(sibling) {
			return sibling, true, nil
		}
		if sibling := filepath.Join(dir, "daemon"); fileExists(sibling) {
			return sibling, false, nil
		}
	}
	if found, lookErr := exec.LookPath("executor"); lookErr == nil {
		return found, true, nil
	}
	if found, lookErr := exec.LookPath("daemon"); lookErr == nil {
		return found, false, nil
	}
	return "", false, errors.New("locate executor or daemon binary (set --executor-bin / BATONAI_EXECUTOR_BIN)")
}

func fileExists(p string) bool {
	_, err := os.Stat(p)
	return err == nil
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
