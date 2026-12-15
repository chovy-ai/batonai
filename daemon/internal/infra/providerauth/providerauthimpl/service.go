// Package providerauthimpl runs coding-agent CLI login/logout/status flows via infra/process.
package providerauthimpl

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"regexp"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providerauth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	providerClaude      = "claude"
	providerCodex       = "codex"
	providerAntigravity = "antigravity"
	loginStartupTTL     = 15 * time.Second
	loginSessionTTL     = 15 * time.Minute
	maxRetained         = 32
)

// Options customizes CLI lookup and timeouts for tests.
type Options struct {
	LookPath   func(string) (string, error)
	StartupTTL time.Duration
	SessionTTL time.Duration
}

// Service implements providerauth.Service with zero database state.
type Service struct {
	processes  process.Manager
	clock      clock.Clock
	ids        idgen.Generator
	logger     *slog.Logger
	lookPath   func(string) (string, error)
	startupTTL time.Duration
	sessionTTL time.Duration
	urlRE      *regexp.Regexp
	codeRE     *regexp.Regexp
	ansiRE     *regexp.Regexp

	mu               sync.Mutex
	logins           map[string]*activeLogin
	order            []string
	activeByProvider map[string]string
}

type activeLogin struct {
	mu       sync.Mutex
	session  providerauth.LoginSession
	execID   string
	stdin    io.WriteCloser
	ready    chan struct{}
	done     chan struct{}
	onUpdate providerauth.ProgressCallback
}

type exitSink struct {
	ch chan process.ExitStatus
}

func (e *exitSink) OnExit(_ context.Context, _ string, status process.ExitStatus) error {
	select {
	case e.ch <- status:
	default:
	}
	return nil
}

var _ providerauth.Service = (*Service)(nil)

// New constructs a providerauth Service.
func New(processes process.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger, opts Options) *Service {
	lookPath := opts.LookPath
	if lookPath == nil {
		lookPath = proc.LookPath
	}
	startupTTL := opts.StartupTTL
	if startupTTL <= 0 {
		startupTTL = loginStartupTTL
	}
	sessionTTL := opts.SessionTTL
	if sessionTTL <= 0 {
		sessionTTL = loginSessionTTL
	}
	return &Service{
		processes:        processes,
		clock:            clk,
		ids:              ids,
		logger:           logger.With("module", "providerauth"),
		lookPath:         lookPath,
		startupTTL:       startupTTL,
		sessionTTL:       sessionTTL,
		urlRE:            regexp.MustCompile(`https?://[^\s"'<>]+`),
		codeRE:           regexp.MustCompile(`\b[A-Z0-9]{4,5}-[A-Z0-9]{4,5}\b`),
		ansiRE:           regexp.MustCompile(`\x1b\[[0-9;?]*[A-Za-z]`),
		logins:           make(map[string]*activeLogin),
		activeByProvider: make(map[string]string),
	}
}

// GetAuthStatus inspects one provider (or all supported providers when provider == "").
func (s *Service) GetAuthStatus(ctx context.Context, provider string) ([]providerauth.Account, error) {
	targets, err := normalizeProviders(provider)
	if err != nil {
		return nil, err
	}
	accounts := make([]providerauth.Account, 0, len(targets))
	for _, p := range targets {
		accounts = append(accounts, s.checkProviderStatus(ctx, p))
	}
	return accounts, nil
}

// StartLogin launches an interactive provider CLI login flow and waits up to startupTTL for
// the verification URL / device code (or early process exit).
func (s *Service) StartLogin(ctx context.Context, provider string, onUpdate providerauth.ProgressCallback) (providerauth.LoginSession, error) {
	provider = strings.ToLower(strings.TrimSpace(provider))
	bin, args, err := s.loginCommand(provider)
	if err != nil {
		return providerauth.LoginSession{}, err
	}
	entry, err := s.registerLogin(provider, onUpdate)
	if err != nil {
		return providerauth.LoginSession{}, err
	}
	sink := &exitSink{ch: make(chan process.ExitStatus, 1)}
	handle, err := s.processes.Start(ctx, &process.Spec{
		Path:  bin,
		Args:  args,
		Env:   mergeEnv(os.Environ(), "BROWSER=/usr/bin/true", "NO_COLOR=1"),
		Stdio: true,
	}, sink)
	if err != nil {
		s.finishLogin(entry, providerauth.LoginStatusFailed, "", fmt.Sprintf("start %s login: %v", provider, err))
		return providerauth.LoginSession{}, fmt.Errorf("start %s login: %w", provider, providerauth.ErrLoginFailed.With("provider", provider))
	}

	entry.mu.Lock()
	entry.execID = handle.ID
	entry.stdin = handle.Stdin
	entry.mu.Unlock()

	monitorCtx := context.WithoutCancel(ctx)
	safego.Go(func() { s.monitorLogin(monitorCtx, entry, handle, sink.ch) }, func(v any) {
		s.logger.Error("provider login monitor panicked", "provider", provider, "error", v)
		s.finishLogin(entry, providerauth.LoginStatusFailed, "", "login monitor panicked")
	})

	timer := time.NewTimer(s.startupTTL)
	defer timer.Stop()
	select {
	case <-entry.ready:
	case <-entry.done:
	case <-timer.C:
		s.markAwaiting(entry)
	case <-ctx.Done():
		return entry.snapshot(), fmt.Errorf("wait for %s login startup: %w", provider, ctx.Err())
	}
	return entry.snapshot(), nil
}

// GetLoginSession returns the latest snapshot of an existing login session.
func (s *Service) GetLoginSession(_ context.Context, loginID string) (providerauth.LoginSession, error) {
	entry, ok := s.lookup(loginID)
	if !ok {
		return providerauth.LoginSession{}, fmt.Errorf("get login session: %w", providerauth.ErrLoginNotFound.With("login_id", loginID))
	}
	return entry.snapshot(), nil
}

// SubmitAuthCode writes an authorization code to a waiting login process's stdin.
// The code is forwarded solely in memory and is never stored or logged (§9.11.9).
func (s *Service) SubmitAuthCode(_ context.Context, loginID, code string) (providerauth.LoginSession, error) {
	entry, ok := s.lookup(loginID)
	if !ok {
		return providerauth.LoginSession{}, fmt.Errorf("submit auth code: %w", providerauth.ErrLoginNotFound.With("login_id", loginID))
	}
	code = strings.TrimSpace(code)
	if code == "" {
		return providerauth.LoginSession{}, fmt.Errorf("submit auth code: %w", providerauth.ErrLoginNotAwaitingCode.With("login_id", loginID))
	}
	entry.mu.Lock()
	status := entry.session.Status
	stdin := entry.stdin
	entry.mu.Unlock()
	if status != providerauth.LoginStatusAwaitingUser && status != providerauth.LoginStatusStarting {
		return providerauth.LoginSession{}, fmt.Errorf("submit auth code: %w", providerauth.ErrLoginNotAwaitingCode.With("login_id", loginID, "status", string(status)))
	}
	if stdin == nil {
		return providerauth.LoginSession{}, fmt.Errorf("submit auth code: %w", providerauth.ErrLoginNotAwaitingCode.With("login_id", loginID))
	}
	if _, err := io.WriteString(stdin, code+"\n"); err != nil {
		return providerauth.LoginSession{}, fmt.Errorf("write auth code: %w", err)
	}
	return entry.snapshot(), nil
}

// CancelLogin terminates an active login session.
func (s *Service) CancelLogin(ctx context.Context, loginID string) (providerauth.LoginSession, error) {
	entry, ok := s.lookup(loginID)
	if !ok {
		return providerauth.LoginSession{}, fmt.Errorf("cancel login: %w", providerauth.ErrLoginNotFound.With("login_id", loginID))
	}
	entry.mu.Lock()
	execID := entry.execID
	terminal := entry.session.Status.IsTerminal()
	entry.mu.Unlock()
	if terminal {
		return entry.snapshot(), nil
	}
	s.finishLogin(entry, providerauth.LoginStatusCancelled, "", "login cancelled")
	if execID != "" {
		if err := s.processes.Signal(ctx, execID, syscall.SIGTERM); err != nil {
			s.logger.Warn("signal cancelled login process failed", "login_id", loginID, "error", err)
		}
	}
	return entry.snapshot(), nil
}

// Logout signs out of the requested provider CLI.
func (s *Service) Logout(ctx context.Context, provider string) error {
	provider = strings.ToLower(strings.TrimSpace(provider))
	bin, args, err := s.logoutCommand(provider)
	if err != nil {
		return err
	}
	_, stderr, exitCode, err := s.runCommand(ctx, bin, args)
	if err != nil {
		return fmt.Errorf("run %s logout: %w", provider, err)
	}
	if exitCode != 0 {
		return fmt.Errorf("logout %s: %w", provider, providerauth.ErrLoginFailed.With("provider", provider, "detail", strings.TrimSpace(stderr)))
	}
	return nil
}

// ActiveLoginCount reports how many provider login flows are currently non-terminal.
func (s *Service) ActiveLoginCount() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	count := 0
	for _, entry := range s.logins {
		if !entry.snapshot().Status.IsTerminal() {
			count++
		}
	}
	return count
}

func (s *Service) registerLogin(provider string, onUpdate providerauth.ProgressCallback) (*activeLogin, error) {
	rawID, err := s.ids.New()
	if err != nil {
		return nil, fmt.Errorf("generate login id: %w", err)
	}
	id := rawID.String()
	now := s.clock.Now()
	entry := &activeLogin{
		session: providerauth.LoginSession{
			ID:        id,
			Provider:  provider,
			Status:    providerauth.LoginStatusStarting,
			CreatedAt: now,
			UpdatedAt: now,
		},
		ready:    make(chan struct{}),
		done:     make(chan struct{}),
		onUpdate: onUpdate,
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	if existingID, ok := s.activeByProvider[provider]; ok {
		if existing, found := s.logins[existingID]; found && !existing.snapshot().Status.IsTerminal() {
			return nil, fmt.Errorf("start %s login: %w", provider, providerauth.ErrLoginInProgress.With("provider", provider, "login_id", existingID))
		}
		delete(s.activeByProvider, provider)
	}
	s.logins[id] = entry
	s.order = append(s.order, id)
	s.activeByProvider[provider] = id
	s.pruneLocked()
	return entry, nil
}

func (s *Service) monitorLogin(ctx context.Context, entry *activeLogin, handle process.Handle, exitCh <-chan process.ExitStatus) {
	defer close(entry.done)
	var readWG sync.WaitGroup
	scan := func(r io.ReadCloser) {
		defer readWG.Done()
		if r == nil {
			return
		}
		defer s.closeStream(r)
		scanner := bufio.NewScanner(r)
		scanner.Buffer(make([]byte, 0, 16*1024), 256*1024)
		for scanner.Scan() {
			s.observeLoginLine(entry, scanner.Text())
		}
	}
	readWG.Add(2)
	safego.Go(func() { scan(handle.Stdout) }, func(any) { readWG.Done() })
	safego.Go(func() { scan(handle.Stderr) }, func(any) { readWG.Done() })

	timer := time.NewTimer(s.sessionTTL)
	defer timer.Stop()

	var status process.ExitStatus
	select {
	case status = <-exitCh:
	case <-timer.C:
		s.finishLogin(entry, providerauth.LoginStatusTimedOut, "", "login timed out")
		if err := s.processes.Signal(ctx, handle.ID, syscall.SIGTERM); err != nil {
			s.logger.Warn("signal timed-out login process failed", "error", err)
		}
		return
	}
	readWG.Wait()

	if entry.snapshot().Status.IsTerminal() {
		return
	}
	if status.Code == 0 && status.Signal == 0 {
		acc := s.checkProviderStatus(ctx, entry.snapshot().Provider)
		s.finishLogin(entry, providerauth.LoginStatusCompleted, acc.Account, "")
		return
	}
	s.finishLogin(entry, providerauth.LoginStatusFailed, "", fmt.Sprintf("login process exited with status %d", status.Code))
}

func (s *Service) observeLoginLine(entry *activeLogin, line string) {
	line = s.ansiRE.ReplaceAllString(line, "")
	entry.mu.Lock()
	if entry.session.Status.IsTerminal() {
		entry.mu.Unlock()
		return
	}
	changed := false
	if entry.session.VerificationURL == "" {
		if u := s.urlRE.FindString(line); u != "" {
			entry.session.VerificationURL = strings.TrimRight(u, ".,;)")
			changed = true
		}
	}
	if entry.session.OneTimeCode == "" {
		if c := s.codeRE.FindString(line); c != "" {
			entry.session.OneTimeCode = c
			changed = true
		}
	}
	readyNow := false
	if entry.session.Status == providerauth.LoginStatusStarting && (entry.session.VerificationURL != "" || entry.session.OneTimeCode != "") {
		entry.session.Status = providerauth.LoginStatusAwaitingUser
		entry.session.UpdatedAt = s.clock.Now()
		changed = true
		readyNow = true
	} else if changed {
		entry.session.UpdatedAt = s.clock.Now()
	}
	snap := entry.session
	cb := entry.onUpdate
	entry.mu.Unlock()

	if readyNow {
		closeOnce(entry.ready)
	}
	if changed && cb != nil {
		cb(snap)
	}
}

func (s *Service) markAwaiting(entry *activeLogin) {
	entry.mu.Lock()
	if entry.session.Status != providerauth.LoginStatusStarting {
		entry.mu.Unlock()
		return
	}
	entry.session.Status = providerauth.LoginStatusAwaitingUser
	entry.session.UpdatedAt = s.clock.Now()
	snap := entry.session
	cb := entry.onUpdate
	entry.mu.Unlock()
	closeOnce(entry.ready)
	if cb != nil {
		cb(snap)
	}
}

func (s *Service) finishLogin(entry *activeLogin, status providerauth.LoginStatus, account, errMsg string) {
	entry.mu.Lock()
	if entry.session.Status.IsTerminal() {
		entry.mu.Unlock()
		return
	}
	entry.session.Status = status
	if account != "" {
		entry.session.Account = account
	}
	if errMsg != "" {
		entry.session.ErrorMsg = errMsg
	}
	entry.session.UpdatedAt = s.clock.Now()
	stdin := entry.stdin
	entry.stdin = nil
	snap := entry.session
	cb := entry.onUpdate
	entry.mu.Unlock()

	if stdin != nil {
		s.closeStream(stdin)
	}
	closeOnce(entry.ready)

	s.mu.Lock()
	if s.activeByProvider[snap.Provider] == snap.ID {
		delete(s.activeByProvider, snap.Provider)
	}
	s.mu.Unlock()

	if cb != nil {
		cb(snap)
	}
}

func (s *Service) checkProviderStatus(ctx context.Context, provider string) providerauth.Account {
	bin, args, err := s.statusCommand(provider)
	if err != nil {
		return providerauth.Account{Provider: provider, Detail: err.Error()}
	}
	stdout, stderr, exitCode, runErr := s.runCommand(ctx, bin, args)
	if runErr != nil {
		return providerauth.Account{Provider: provider, Detail: runErr.Error()}
	}
	combined := strings.TrimSpace(stdout)
	if combined == "" {
		combined = strings.TrimSpace(stderr)
	}
	lower := strings.ToLower(combined)
	loggedIn := exitCode == 0 && !strings.Contains(lower, "not logged in") && !strings.Contains(lower, "not signed in")
	account := ""
	if loggedIn && provider == providerAntigravity {
		account = parseSignedInAccount(combined)
	}
	return providerauth.Account{
		Provider: provider,
		LoggedIn: loggedIn,
		Account:  account,
		Detail:   truncateDetail(combined, 256),
	}
}

func parseSignedInAccount(output string) string {
	const prefix = "Signed in as "
	_, rest, ok := strings.Cut(output, prefix)
	if !ok {
		return ""
	}
	fields := strings.Fields(rest)
	if len(fields) == 0 {
		return ""
	}
	return strings.TrimRight(fields[0], ".,;)")
}

func (s *Service) runCommand(ctx context.Context, bin string, args []string) (stdout, stderr string, exitCode int, err error) {
	sink := &exitSink{ch: make(chan process.ExitStatus, 1)}
	handle, err := s.processes.Start(ctx, &process.Spec{
		Path:  bin,
		Args:  args,
		Env:   mergeEnv(os.Environ(), "NO_COLOR=1"),
		Stdio: true,
	}, sink)
	if err != nil {
		return "", "", -1, fmt.Errorf("start process %s: %w", bin, err)
	}
	if handle.Stdin != nil {
		s.closeStream(handle.Stdin)
	}
	var outBuf, errBuf bytes.Buffer
	var wg sync.WaitGroup
	wg.Add(2)
	safego.Go(func() {
		defer wg.Done()
		s.drainLimited(&outBuf, handle.Stdout)
	}, func(any) { wg.Done() })
	safego.Go(func() {
		defer wg.Done()
		s.drainLimited(&errBuf, handle.Stderr)
	}, func(any) { wg.Done() })

	var status process.ExitStatus
	select {
	case status = <-sink.ch:
	case <-ctx.Done():
		if sigErr := s.processes.Signal(context.WithoutCancel(ctx), handle.ID, syscall.SIGTERM); sigErr != nil {
			s.logger.Warn("signal cancelled status command failed", "error", sigErr)
		}
		wg.Wait()
		return outBuf.String(), errBuf.String(), -1, fmt.Errorf("wait for %s: %w", bin, ctx.Err())
	}
	wg.Wait()
	return outBuf.String(), errBuf.String(), status.Code, nil
}

func (s *Service) drainLimited(dst *bytes.Buffer, src io.ReadCloser) {
	if src == nil {
		return
	}
	defer s.closeStream(src)
	if _, err := io.Copy(dst, io.LimitReader(src, 64*1024)); err != nil {
		s.logger.Debug("read provider command stream failed", "error", err)
	}
}

func (s *Service) closeStream(c io.Closer) {
	if err := c.Close(); err != nil {
		s.logger.Debug("close process stream failed", "error", err)
	}
}

func (s *Service) loginCommand(provider string) (string, []string, error) {
	return s.resolveCommand(provider, []string{"login", "--device-auth"}, []string{"auth", "login"}, []string{"login", "--no-browser"})
}

func (s *Service) statusCommand(provider string) (string, []string, error) {
	return s.resolveCommand(provider, []string{"login", "status"}, []string{"auth", "status"}, []string{"login", "--status"})
}

func (s *Service) logoutCommand(provider string) (string, []string, error) {
	return s.resolveCommand(provider, []string{"logout"}, []string{"auth", "logout"}, []string{"logout"})
}

func (s *Service) resolveCommand(provider string, codexArgs, claudeArgs, agyArgs []string) (string, []string, error) {
	switch provider {
	case providerCodex:
		bin, err := s.lookPath("codex")
		if err != nil {
			return "", nil, fmt.Errorf("find codex binary: %w", providerauth.ErrNotInstalled.With("provider", provider))
		}
		return bin, codexArgs, nil
	case providerClaude:
		bin, err := s.lookPath("claude")
		if err != nil {
			return "", nil, fmt.Errorf("find claude binary: %w", providerauth.ErrNotInstalled.With("provider", provider))
		}
		return bin, claudeArgs, nil
	case providerAntigravity:
		bin, err := s.lookPath("agy")
		if err != nil {
			return "", nil, fmt.Errorf("find agy binary: %w", providerauth.ErrNotInstalled.With("provider", provider))
		}
		return bin, agyArgs, nil
	default:
		return "", nil, fmt.Errorf("unsupported provider %q: %w", provider, providerauth.ErrUnsupportedProvider.With("provider", provider))
	}
}

func (s *Service) lookup(id string) (*activeLogin, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.logins[id]
	return entry, ok
}

func (s *Service) pruneLocked() {
	for len(s.order) > maxRetained {
		oldest := s.order[0]
		entry, ok := s.logins[oldest]
		if ok && !entry.snapshot().Status.IsTerminal() {
			break
		}
		delete(s.logins, oldest)
		s.order = s.order[1:]
	}
}

func (l *activeLogin) snapshot() providerauth.LoginSession {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.session
}

func normalizeProviders(provider string) ([]string, error) {
	p := strings.ToLower(strings.TrimSpace(provider))
	if p == "" {
		return []string{providerClaude, providerCodex, providerAntigravity}, nil
	}
	if p != providerClaude && p != providerCodex && p != providerAntigravity {
		return nil, fmt.Errorf("normalize provider %q: %w", p, providerauth.ErrUnsupportedProvider.With("provider", p))
	}
	return []string{p}, nil
}

func mergeEnv(base []string, overrides ...string) []string {
	out := make([]string, 0, len(base)+len(overrides))
	out = append(out, base...)
	out = append(out, overrides...)
	return out
}

func closeOnce(ch chan struct{}) {
	select {
	case <-ch:
	default:
		close(ch)
	}
}

func truncateDetail(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen]
}
