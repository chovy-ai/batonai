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
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/sessionsync"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/sessionsync/sessionsyncimpl"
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
		executorBin string
		idleGrace   time.Duration
		logLevel    string
	)
	flags.BoolVar(&showVersion, "version", false, "print build version")
	flags.StringVar(&executorBin, "executor-bin", "", "override executor binary path")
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
	resolvedBin, err := resolveExecutorBinary(executorBin)
	if err != nil {
		return writeFatal(handshake.ConfigInvalid, err)
	}

	owner, envIgnored, err := secureHome(&cfg)
	if err != nil {
		return writeFatal(handshake.HomeUnavailable, err)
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
	if envIgnored {
		logger.Warn("environment credentials differ from the credentials file; using the file")
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	runner, closeQueue, err := assembleAgentSandbox(ctx, &cfg, owner, resolvedBin, idleGrace, logger)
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

// secureHome prepares the sandbox home (root-only sandbox/ when RunAs is set), loads the permanent
// credentials into cfg and removes them from the process environment so no child inherits them
// (§9.11.10). envIgnored reports that the environment carried credentials other than the file's.
func secureHome(cfg *runtime.Config) (owner *runtimeimpl.Owner, envIgnored bool, err error) {
	if cfg.RunAs != "" {
		if owner, err = runtimeimpl.LookupOwner(cfg.RunAs); err != nil {
			return nil, false, fmt.Errorf("resolve BATONAI_SANDBOX_RUN_AS: %w", err)
		}
	}
	if err := runtimeimpl.PrepareHome(cfg.HomeDir, owner); err != nil {
		return nil, false, fmt.Errorf("prepare sandbox home: %w", err)
	}
	creds, envIgnored, err := runtimeimpl.EnsureCredentials(cfg.HomeDir, cfg.SandboxToken, cfg.ControlKey)
	if err != nil {
		return nil, false, fmt.Errorf("load sandbox credentials: %w", err)
	}
	cfg.SandboxToken, cfg.ControlKey = creds.SandboxToken, creds.ControlKey
	for _, key := range []string{runtime.EnvSandboxToken, runtime.EnvControlKey} {
		if err := os.Unsetenv(key); err != nil {
			return nil, false, fmt.Errorf("unset %s: %w", key, err)
		}
	}
	return owner, envIgnored, nil
}

func assembleAgentSandbox(
	ctx context.Context,
	cfg *runtime.Config,
	owner *runtimeimpl.Owner,
	executorBinary string,
	idleGrace time.Duration,
	logger *slog.Logger,
) (*runtimeimpl.Runner, func(), error) {
	refs := &sandboxRefs{}
	procMgr := newExecutorManager(cfg, owner, executorBinary, refs, logger)

	proxy := daemonproxyimpl.New(procMgr, func(act daemonproxy.Activity) {
		if k := refs.kind(); k != nil {
			k.OnProxyActivity(act)
		}
	}, logger)

	// The local command queue lives in the persistent sandbox home (C25).
	store, err := commandqueueimpl.OpenStore(ctx, filepath.Join(cfg.HomeDir, "sandbox", "commands.db"))
	if err != nil {
		return nil, nil, fmt.Errorf("open command queue: %w", err)
	}
	queue := commandqueueimpl.New(store,
		commandqueueimpl.NewServerClient(nil, cfg.ServerURL, cfg.SandboxToken),
		commandqueueimpl.NewExecutor(procMgr),
		commandqueueimpl.Options{}, logger)
	closeQueue := queue.Stop
	sessionSync := sessionsyncimpl.New(procMgr, cfg.ServerURL, cfg.SandboxToken, sessionsyncimpl.Options{
		WaitForRegistration: true,
		OnStatusFunc: func(st sessionsync.ExecutorStatus) {
			if k := refs.kind(); k != nil {
				k.OnExecutorStatus(st)
			}
		},
	}, logger)
	kind := agentimpl.New(&agentimpl.Options{
		Process:         procMgr,
		Proxy:           proxy,
		SessionSync:     sessionSync,
		Commands:        queue,
		NormalIdleGrace: idleGrace,
		BackgroundGrace: cfg.BackgroundGrace,
	}, logger)
	regClient := registryimpl.New(nil, cfg.ServerURL, cfg.SandboxToken)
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
			queue.MarkRegistered()
			sessionSync.MarkRegistered()
		},
	})
	refs.set(kind)
	kind.SetStatusNotifier(runner.NotifyStatusChange)
	return runner, closeQueue, nil
}

// newExecutorManager launches the executor as the sandbox owner and routes its lifecycle to the Kind.
func newExecutorManager(
	cfg *runtime.Config,
	owner *runtimeimpl.Owner,
	executorBinary string,
	refs *sandboxRefs,
	logger *slog.Logger,
) daemonprocess.Manager {
	var runAs *daemonprocessimpl.User
	if owner != nil {
		runAs = &daemonprocessimpl.User{Name: owner.Name, UID: owner.UID, GID: owner.GID}
	}
	return daemonprocessimpl.New(&daemonprocessimpl.Options{
		RunAs:           runAs,
		Binary:          executorBinary,
		SandboxHome:     cfg.HomeDir,
		ExpectedVersion: buildinfo.Version,
		Callbacks: daemonprocess.Callbacks{
			OnReady: func(inst *daemonprocess.Instance) {
				if k := refs.kind(); k != nil {
					k.OnExecutorReady(inst)
				}
			},
			OnExit: func(reason string, willRestart bool) {
				if k := refs.kind(); k != nil {
					k.OnExecutorExit(reason, willRestart)
				}
			},
		},
	}, logger)
}

// sandboxRefs lets callbacks created before the Kind reach it once it exists.
type sandboxRefs struct {
	mu      sync.RWMutex
	kindRef *agentimpl.Kind
}

func (r *sandboxRefs) set(k *agentimpl.Kind) {
	r.mu.Lock()
	r.kindRef = k
	r.mu.Unlock()
}

func (r *sandboxRefs) kind() *agentimpl.Kind {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.kindRef
}

// resolveExecutorBinary finds the executor: the explicit path, else the executor next to this
// binary, else the one on PATH.
func resolveExecutorBinary(explicit string) (string, error) {
	if explicit != "" {
		if _, err := os.Stat(explicit); err != nil {
			return "", fmt.Errorf("executor binary %s: %w", explicit, err)
		}
		return explicit, nil
	}
	if exe, err := os.Executable(); err == nil {
		if sibling := filepath.Join(filepath.Dir(exe), "executor"); fileExists(sibling) {
			return sibling, nil
		}
	}
	if found, err := exec.LookPath("executor"); err == nil {
		return found, nil
	}
	return "", errors.New("locate executor binary (set --executor-bin / BATONAI_EXECUTOR_BIN)")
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
