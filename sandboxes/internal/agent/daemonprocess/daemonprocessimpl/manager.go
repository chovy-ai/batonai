// Package daemonprocessimpl launches and supervises the executor process inside an agent sandbox.
package daemonprocessimpl

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

const (
	reasonVersionMismatch = "version_mismatch"
	defaultMaxRestarts    = 5
	defaultHealthyWindow  = 30 * time.Second
	stderrLimitBytes      = 8192
)

// Options configures how Manager locates and supervises the daemon binary.
type Options struct {
	Binary          string
	SandboxHome     string
	ExpectedVersion string
	ExtraArgs       []string
	ReadyTimeout    time.Duration
	ExitTimeout     time.Duration
	MaxRestarts     int
	HealthyWindow   time.Duration
	RestartBackoff  func(attempt int) time.Duration
	Callbacks       daemonprocess.Callbacks
	// RunAs, when set, is the agent user: the executor, and so every agent it starts, runs as this
	// user (architecture §9.11.10). The sandbox program must then be root. Nil keeps the sandbox
	// program's own user (local development).
	RunAs *User
}

// User is the account the executor runs as.
type User struct {
	Name string
	UID  uint32
	GID  uint32
}

type runningChild struct {
	cmd      *exec.Cmd
	stdin    io.WriteCloser
	channel  net.Conn         // the sandbox program's end of the socket pair
	client   *http.ClientConn // the HTTP/2 connection over channel, once the executor is ready
	instance *daemonprocess.Instance
	done     chan childExit
	started  time.Time
}

// closeChannel ends the connection to the executor; it is idempotent.
func (c *runningChild) closeChannel() error {
	if c.client != nil {
		// Closing the HTTP/2 connection also closes channel.
		if err := c.client.Close(); err != nil {
			return fmt.Errorf("close HTTP/2 connection to executor: %w", err)
		}
		return nil
	}
	if c.channel != nil {
		if err := c.channel.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
			return fmt.Errorf("close executor connection: %w", err)
		}
	}
	return nil
}

type childExit struct {
	code   int
	fatal  handshake.Fatal
	stderr string
	err    error
}

// Manager implements daemonprocess.Manager (§9.11.6).
type Manager struct {
	opts   Options
	logger *slog.Logger

	mu      sync.RWMutex
	child   *runningChild
	running bool
	reason  string
	stopped bool

	watchCtx    context.Context
	watchCancel context.CancelFunc
	watchWG     sync.WaitGroup
}

var _ daemonprocess.Manager = (*Manager)(nil)

// New constructs a daemon process supervisor.
func New(opts *Options, logger *slog.Logger) *Manager {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	cfg := *opts
	if cfg.ExpectedVersion == "" {
		cfg.ExpectedVersion = buildinfo.Version
	}
	if cfg.ReadyTimeout <= 0 {
		cfg.ReadyTimeout = handshake.ReadyBudget
	}
	if cfg.ExitTimeout <= 0 {
		cfg.ExitTimeout = handshake.ExitBudget
	}
	if cfg.MaxRestarts <= 0 {
		cfg.MaxRestarts = defaultMaxRestarts
	}
	if cfg.HealthyWindow <= 0 {
		cfg.HealthyWindow = defaultHealthyWindow
	}
	if cfg.RestartBackoff == nil {
		cfg.RestartBackoff = registry.Backoff
	}
	return &Manager{
		opts:   cfg,
		logger: logger.With("module", "daemonprocess"),
	}
}

// Start prepares persistent directories, launches the daemon, verifies handshake, and begins supervision.
func (m *Manager) Start(ctx context.Context) error {
	if err := ensureLayout(m.opts.SandboxHome); err != nil {
		return &handshake.ProcessError{Reason: handshake.HomeUnavailable, Err: err}
	}
	child, err := m.launchOnce(ctx)
	if err != nil {
		return err
	}
	watchCtx, watchCancel := context.WithCancel(context.WithoutCancel(ctx))
	m.mu.Lock()
	m.child = child
	m.running = true
	m.reason = ""
	m.stopped = false
	m.watchCtx = watchCtx
	m.watchCancel = watchCancel
	m.mu.Unlock()

	if m.opts.Callbacks.OnReady != nil {
		m.opts.Callbacks.OnReady(child.instance)
	}
	m.watchWG.Go(func() { m.superviseLoop(watchCtx, child) })
	return nil
}

// Current returns the currently running daemon instance, or nil if unavailable.
func (m *Manager) Current() *daemonprocess.Instance {
	m.mu.RLock()
	defer m.mu.RUnlock()
	if !m.running || m.child == nil {
		return nil
	}
	return m.child.instance
}

// State returns the supervisor's health snapshot.
func (m *Manager) State() daemonprocess.State {
	m.mu.RLock()
	defer m.mu.RUnlock()
	var inst *daemonprocess.Instance
	if m.running && m.child != nil {
		inst = m.child.instance
	}
	return daemonprocess.State{
		Running:  m.running,
		Reason:   m.reason,
		Instance: inst,
	}
}

// Stop terminates the supervised daemon gracefully and stops automatic restarts.
func (m *Manager) Stop(ctx context.Context) error {
	m.mu.Lock()
	m.stopped = true
	cancel := m.watchCancel
	child := m.child
	m.running = false
	m.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	stopErr := m.terminateChild(ctx, child)
	m.watchWG.Wait()
	return stopErr
}

// IsRestartable reports whether a daemon failure reason permits automatic restart (§9.11.6).
func IsRestartable(reason string) bool {
	switch handshake.Reason(reason) {
	case handshake.ConfigInvalid,
		handshake.HomeLocked,
		handshake.HomeUnavailable,
		handshake.DBNewerThanApp,
		handshake.DBCorrupted,
		handshake.MigrationFailed:
		return false
	case handshake.ListenFailed,
		handshake.TLSUnavailable,
		handshake.BackupFailed,
		handshake.StartupTimeout,
		handshake.ProcessUnavailable,
		handshake.RuntimeUnrecoverable:
		return true
	default:
		return reason != reasonVersionMismatch
	}
}

func (m *Manager) superviseLoop(ctx context.Context, current *runningChild) {
	consecutiveFailures := 0
	for {
		select {
		case <-ctx.Done():
			return
		case exit := <-current.done:
			if m.isStopped() || ctx.Err() != nil {
				return
			}
			uptime := time.Since(current.started)
			if uptime >= m.opts.HealthyWindow {
				consecutiveFailures = 0
			}
			// The executor keeps no data, so an unexpected exit is always followed by a restart
			// (cloud-agent-design 5.1); only failed relaunches are bounded below.
			reason := exitFailureReason(&exit)
			m.logger.Error("executor exited unexpectedly",
				"code", exit.code, "reason", reason, "uptime", uptime)
			if err := current.closeChannel(); err != nil {
				m.logger.Debug("close connection to exited executor", "error", err)
			}

			m.mu.Lock()
			m.running = false
			m.reason = reason
			m.child = nil
			m.mu.Unlock()
			if m.opts.Callbacks.OnExit != nil {
				m.opts.Callbacks.OnExit(reason, true)
			}
			next, ok := m.restartLoop(ctx, &consecutiveFailures)
			if !ok {
				return
			}
			current = next
		}
	}
}

func (m *Manager) restartLoop(ctx context.Context, consecutiveFailures *int) (*runningChild, bool) {
	for *consecutiveFailures < m.opts.MaxRestarts {
		delay := m.opts.RestartBackoff(*consecutiveFailures)
		*consecutiveFailures++
		m.logger.Info("scheduling daemon restart", "attempt", *consecutiveFailures, "delay", delay)
		if !sleepFor(ctx, delay) || m.isStopped() {
			return nil, false
		}
		child, canContinue := m.tryRestartOnce(ctx, *consecutiveFailures)
		if child != nil {
			return child, true
		}
		if !canContinue {
			return nil, false
		}
	}
	return nil, false
}

func (m *Manager) tryRestartOnce(ctx context.Context, attempt int) (*runningChild, bool) {
	startCtx, cancel := context.WithTimeout(ctx, m.opts.ReadyTimeout)
	child, err := m.launchOnce(startCtx)
	cancel()
	if err == nil {
		return m.acceptRestartedChild(ctx, child), false
	}
	reason := errorFailureReason(err)
	m.logger.Error("daemon restart attempt failed", "attempt", attempt, "reason", reason, "error", err)
	canContinue := IsRestartable(reason) && attempt < m.opts.MaxRestarts
	m.mu.Lock()
	m.reason = reason
	m.mu.Unlock()
	if m.opts.Callbacks.OnExit != nil {
		m.opts.Callbacks.OnExit(reason, canContinue)
	}
	return nil, canContinue
}

func (m *Manager) acceptRestartedChild(ctx context.Context, child *runningChild) *runningChild {
	m.mu.Lock()
	if m.stopped {
		m.mu.Unlock()
		if stopErr := m.terminateChild(ctx, child); stopErr != nil {
			m.logger.Warn("terminate daemon after late stop", "error", stopErr)
		}
		return nil
	}
	m.child = child
	m.running = true
	m.reason = ""
	m.mu.Unlock()
	m.logger.Info("daemon restarted successfully", "pid", child.instance.PID)
	if m.opts.Callbacks.OnReady != nil {
		m.opts.Callbacks.OnReady(child.instance)
	}
	return child
}

func sleepFor(ctx context.Context, d time.Duration) bool {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

// executorChannelFD is the descriptor the executor inherits its end of the socket pair on: the
// first of exec.Cmd.ExtraFiles.
const executorChannelFD = 3

func (m *Manager) launchOnce(ctx context.Context) (*runningChild, error) {
	token, err := generateToken()
	if err != nil {
		return nil, fmt.Errorf("generate daemon token: %w", err)
	}
	channel, executorEnd, err := newChannel()
	if err != nil {
		return nil, &handshake.ProcessError{Reason: handshake.ListenFailed, Err: err}
	}
	args := []string{
		"--listen", fmt.Sprintf("fd:%d", executorChannelFD),
		"--exit-on-stdin-eof",
	}
	args = append(args, m.opts.ExtraArgs...)

	//nolint:gosec // The daemon binary path is explicitly configured by the sandbox runtime.
	cmd := exec.CommandContext(context.WithoutCancel(ctx), m.opts.Binary, args...)
	cmd.Env = buildDaemonEnv(os.Environ(), m.opts.SandboxHome, token, m.opts.RunAs)
	cmd.Dir = filepath.Join(m.opts.SandboxHome, "daemon")
	cmd.ExtraFiles = []*os.File{executorEnd}
	cmd.SysProcAttr = runAs(m.opts.RunAs)

	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("open daemon stdin: %w", errors.Join(err, channel.Close(), executorEnd.Close()))
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("open daemon stdout: %w", errors.Join(err, stdin.Close(), channel.Close(), executorEnd.Close()))
	}
	stderr := &redactingTail{secret: token}
	cmd.Stderr = stderr

	startErr := cmd.Start()
	// The executor holds its own copy; ours must go so the executor alone owns that end.
	closeErr := executorEnd.Close()
	if startErr != nil {
		return nil, &handshake.ProcessError{
			Reason: handshake.RuntimeUnrecoverable,
			Err:    fmt.Errorf("start daemon binary %s: %w", m.opts.Binary, errors.Join(startErr, closeErr, stdin.Close(), stdout.Close(), channel.Close())),
		}
	}
	child := &runningChild{cmd: cmd, stdin: stdin, channel: channel}
	if closeErr != nil {
		m.logger.Warn("close executor end of socket pair", "error", closeErr)
	}

	readyCh := make(chan handshake.Ready, 1)
	doneCh := make(chan childExit, 1)
	child.done = doneCh
	go observeDaemonOutput(cmd, stdout, stderr, readyCh, doneCh)

	ready, err := m.awaitReady(ctx, readyCh, doneCh)
	if err == nil {
		child.client, err = channelClient(ctx, channel)
	}
	if err == nil {
		child.instance, err = buildInstance(&ready, token, child.client, m.opts.ExpectedVersion)
	}
	if err != nil {
		if stopErr := m.terminateChild(context.WithoutCancel(ctx), child); stopErr != nil {
			m.logger.Warn("terminate daemon after failed startup", "error", stopErr)
		}
		return nil, err
	}
	m.logger.Info("daemon ready", "pid", child.instance.PID, "version", child.instance.Version)
	child.started = time.Now()
	return child, nil
}

func (m *Manager) awaitReady(ctx context.Context, readyCh <-chan handshake.Ready, doneCh <-chan childExit) (handshake.Ready, error) {
	timer := time.NewTimer(m.opts.ReadyTimeout)
	defer timer.Stop()
	select {
	case ready := <-readyCh:
		return ready, nil
	case exit := <-doneCh:
		reason := exitFailureReason(&exit)
		msg := exit.fatal.Msg
		if msg == "" {
			msg = fmt.Sprintf("daemon exited before ready (code %d): %s", exit.code, strings.TrimSpace(exit.stderr))
		}
		return handshake.Ready{}, &handshake.ProcessError{Reason: handshake.Reason(reason), Err: errors.New(msg)}
	case <-timer.C:
		return handshake.Ready{}, &handshake.ProcessError{Reason: handshake.StartupTimeout, Err: errors.New("daemon startup timed out")}
	case <-ctx.Done():
		return handshake.Ready{}, fmt.Errorf("wait for daemon ready: %w", ctx.Err())
	}
}

func (m *Manager) terminateChild(ctx context.Context, child *runningChild) error {
	if child == nil || child.cmd == nil || child.cmd.Process == nil {
		return nil
	}
	if err := child.closeChannel(); err != nil {
		m.logger.Debug("close executor connection", "error", err)
	}
	if child.stdin != nil {
		if err := child.stdin.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
			m.logger.Debug("close daemon stdin", "error", err)
		}
	}
	if err := child.cmd.Process.Signal(syscall.SIGTERM); err != nil && !errors.Is(err, os.ErrProcessDone) {
		m.logger.Debug("signal daemon SIGTERM", "error", err)
	}
	timer := time.NewTimer(m.opts.ExitTimeout)
	defer timer.Stop()
	select {
	case <-child.done:
		return nil
	case <-timer.C:
		if err := child.cmd.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
			return fmt.Errorf("kill unresponsive daemon: %w", err)
		}
		<-child.done
		return nil
	case <-ctx.Done():
		if err := child.cmd.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
			return fmt.Errorf("kill daemon on cancel: %w", err)
		}
		<-child.done
		return nil
	}
}

func (m *Manager) isStopped() bool {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.stopped
}

func observeDaemonOutput(
	cmd *exec.Cmd,
	stdout io.ReadCloser,
	stderr *redactingTail,
	readyCh chan<- handshake.Ready,
	doneCh chan<- childExit,
) {
	defer func() {
		if err := stdout.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
			return
		}
	}()
	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	sentReady := false
	var fatal handshake.Fatal
	for scanner.Scan() {
		parseStdoutLine(scanner.Text(), &sentReady, &fatal, readyCh)
	}
	err := cmd.Wait()
	code := waitExitCode(err)
	doneCh <- childExit{code: code, fatal: fatal, stderr: stderr.String(), err: err}
	close(doneCh)
}

func parseStdoutLine(raw string, sentReady *bool, fatal *handshake.Fatal, readyCh chan<- handshake.Ready) {
	line := strings.TrimSpace(raw)
	if line == "" {
		return
	}
	var header struct {
		Event string `json:"event"`
	}
	if err := json.Unmarshal([]byte(line), &header); err != nil {
		return
	}
	switch header.Event {
	case handshake.ReadyEvent:
		if *sentReady {
			return
		}
		var ready handshake.Ready
		if err := json.Unmarshal([]byte(line), &ready); err == nil {
			*sentReady = true
			readyCh <- ready
		}
	case handshake.FatalEvent:
		var parsed handshake.Fatal
		if err := json.Unmarshal([]byte(line), &parsed); err == nil {
			*fatal = parsed
		}
	}
}

func waitExitCode(err error) int {
	if err == nil {
		return 0
	}
	if exitErr, ok := errors.AsType[*exec.ExitError](err); ok {
		return exitErr.ExitCode()
	}
	return -1
}

// newChannel creates the connected socket pair between the sandbox program and the executor
// (architecture §9.11.10). It has no address: whoever holds a descriptor is the peer, so no other
// process, the agents included, can connect. Both ends are close-on-exec; exec.Cmd hands the
// executor's end to the executor alone.
func newChannel() (parent net.Conn, executor *os.File, err error) {
	syscall.ForkLock.RLock()
	fds, err := syscall.Socketpair(syscall.AF_UNIX, syscall.SOCK_STREAM, 0)
	if err == nil {
		syscall.CloseOnExec(fds[0])
		syscall.CloseOnExec(fds[1])
	}
	syscall.ForkLock.RUnlock()
	if err != nil {
		return nil, nil, fmt.Errorf("create executor socket pair: %w", err)
	}
	parentFile := os.NewFile(uintptr(fds[0]), "executor-channel")
	executor = os.NewFile(uintptr(fds[1]), "executor-channel")
	parent, err = net.FileConn(parentFile) // a duplicate; parentFile itself is no longer needed
	if closeErr := parentFile.Close(); err != nil || closeErr != nil {
		if parent != nil {
			closeErr = errors.Join(closeErr, parent.Close())
		}
		return nil, nil, fmt.Errorf("use executor socket pair: %w", errors.Join(err, closeErr, executor.Close()))
	}
	return parent, executor, nil
}

// channelClient opens the single HTTP/2 connection (h2c) over channel. Every call to the executor,
// the event stream included, is a stream on it; at the executor's concurrency limit a call waits
// rather than opening a second connection, which channel could not provide.
func channelClient(ctx context.Context, channel net.Conn) (*http.ClientConn, error) {
	protocols := new(http.Protocols)
	protocols.SetUnencryptedHTTP2(true)
	transport := &http.Transport{
		Protocols:   protocols,
		DialContext: func(context.Context, string, string) (net.Conn, error) { return channel, nil },
	}
	client, err := transport.NewClientConn(ctx, "http", executorHost)
	if err != nil {
		return nil, &handshake.ProcessError{Reason: handshake.RuntimeUnrecoverable, Err: fmt.Errorf("open HTTP/2 connection to executor: %w", err)}
	}
	return client, nil
}

// runAs starts the executor as user; nil keeps the sandbox program's identity.
func runAs(user *User) *syscall.SysProcAttr {
	if user == nil {
		return nil
	}
	return &syscall.SysProcAttr{Credential: &syscall.Credential{Uid: user.UID, Gid: user.GID, Groups: []uint32{}}}
}

// executorHost names the executor in request URLs; requests go over the socket pair, never to DNS.
const (
	executorHost    = "executor:80"
	executorBaseURL = "http://executor"
)

func buildInstance(ready *handshake.Ready, token string, client *http.ClientConn, expectedVersion string) (*daemonprocess.Instance, error) {
	if expectedVersion != "" && ready.Version != expectedVersion {
		return nil, &handshake.ProcessError{
			Reason: handshake.Reason(reasonVersionMismatch),
			Err:    fmt.Errorf("daemon version %q does not match sandbox version %q", ready.Version, expectedVersion),
		}
	}
	var startedAt time.Time
	if ready.StartedAt > 0 {
		startedAt = time.UnixMilli(ready.StartedAt).UTC()
	}
	return &daemonprocess.Instance{
		PID:        ready.PID,
		Version:    ready.Version,
		InstanceID: ready.InstanceID,
		StartedAt:  startedAt,
		BaseURL:    executorBaseURL,
		Token:      token,
		HTTPClient: &http.Client{
			Transport:     client,
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}, nil
}

func ensureLayout(sandboxHome string) error {
	for _, sub := range []string{"daemon", "home", "workspaces", "sandbox"} {
		dir := filepath.Join(sandboxHome, sub)
		if err := os.MkdirAll(dir, 0o750); err != nil {
			return fmt.Errorf("create sandbox directory %s: %w", dir, err)
		}
	}
	return nil
}

// buildDaemonEnv returns the child's environment: the sandbox program's own environment without
// any BATONAI_* variable (the sandbox token and control key must never reach the executor, the
// agents or their shell commands; §9.11.10), plus the child's own settings. HOME is the agent's
// home so providers find their configuration there; USER and LOGNAME name the agent user.
func buildDaemonEnv(base []string, sandboxHome, token string, user *User) []string {
	overrides := map[string]string{
		"BATONAI_HOME":         filepath.Join(sandboxHome, "daemon"),
		"HOME":                 filepath.Join(sandboxHome, "home"),
		"BATONAI_DAEMON_TOKEN": token,
	}
	if user != nil {
		overrides["USER"], overrides["LOGNAME"] = user.Name, user.Name
	}
	out := make([]string, 0, len(base)+len(overrides))
	for _, entry := range base {
		key, _, _ := strings.Cut(entry, "=")
		if strings.HasPrefix(key, "BATONAI_") {
			continue
		}
		if _, replaced := overrides[key]; replaced {
			continue
		}
		out = append(out, entry)
	}
	for k, v := range overrides {
		out = append(out, k+"="+v)
	}
	return out
}

func generateToken() (string, error) {
	var raw [32]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return "", fmt.Errorf("read random bytes: %w", err)
	}
	return hex.EncodeToString(raw[:]), nil
}

func exitFailureReason(exit *childExit) string {
	if exit.fatal.Reason != "" {
		return string(exit.fatal.Reason)
	}
	return string(handshake.RuntimeUnrecoverable)
}

func errorFailureReason(err error) string {
	var procErr *handshake.ProcessError
	if errors.As(err, &procErr) && procErr.Reason != "" {
		return string(procErr.Reason)
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return string(handshake.StartupTimeout)
	}
	return string(handshake.RuntimeUnrecoverable)
}

type redactingTail struct {
	mu     sync.Mutex
	buf    bytes.Buffer
	secret string
}

func (r *redactingTail) Write(p []byte) (int, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	clean := strings.ReplaceAll(string(p), r.secret, "[redacted]")
	r.buf.WriteString(clean)
	if r.buf.Len() > stderrLimitBytes {
		trimmed := r.buf.Bytes()[r.buf.Len()-stderrLimitBytes:]
		r.buf.Reset()
		r.buf.Write(trimmed)
	}
	return len(p), nil
}

func (r *redactingTail) String() string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.buf.String()
}
