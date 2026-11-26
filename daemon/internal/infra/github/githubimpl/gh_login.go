package githubimpl

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// StartLogin initiates an in-app `gh auth login --web` Device Flow session and returns once the
// one-time code and verification URL are captured (or the process exits early).
func (s *Service) StartLogin(ctx context.Context, input github.StartLoginInput, onUpdate func(github.LoginSession)) (github.LoginSession, error) {
	if store.InWriteTx(ctx) {
		return github.LoginSession{}, store.ErrInWriteTx
	}
	host := normalizeHost(input.Host)
	args := []string{"auth", "login", "--hostname", host, "--git-protocol", "https", "--skip-ssh-key", "--web"}
	if scopes := joinScopes(input.Scopes); scopes != "" {
		args = append(args, "--scopes", scopes)
	}
	return s.startDeviceFlowSession(ctx, host, args, onUpdate)
}

// RefreshScopes initiates `gh auth refresh` to request additional OAuth scopes on a host.
func (s *Service) RefreshScopes(ctx context.Context, host string, scopes []string, onUpdate func(github.LoginSession)) (github.LoginSession, error) {
	if store.InWriteTx(ctx) {
		return github.LoginSession{}, store.ErrInWriteTx
	}
	host = normalizeHost(host)
	args := []string{"auth", "refresh", "--hostname", host}
	if joined := joinScopes(scopes); joined != "" {
		args = append(args, "--scopes", joined)
	}
	return s.startDeviceFlowSession(ctx, host, args, onUpdate)
}

// GetLoginSession returns the latest snapshot of an in-app login session.
func (s *Service) GetLoginSession(_ context.Context, loginID string) (github.LoginSession, error) {
	s.loginMu.Lock()
	entry, ok := s.logins[loginID]
	if !ok {
		s.loginMu.Unlock()
		return github.LoginSession{}, github.ErrGHLoginNotFound
	}
	snap := entry.session
	s.loginMu.Unlock()
	return snap, nil
}

// CancelLogin terminates an active in-app login session.
func (s *Service) CancelLogin(_ context.Context, loginID string) error {
	s.loginMu.Lock()
	entry, ok := s.logins[loginID]
	if !ok {
		s.loginMu.Unlock()
		return github.ErrGHLoginNotFound
	}
	cancel := entry.cancel
	status := entry.session.Status
	s.loginMu.Unlock()

	if status == github.LoginStatusCompleted || status == github.LoginStatusFailed ||
		status == github.LoginStatusCancelled || status == github.LoginStatusTimedOut {
		return nil
	}
	if cancel != nil {
		cancel()
	}
	return nil
}

func (s *Service) startDeviceFlowSession(ctx context.Context, host string, args []string, onUpdate func(github.LoginSession)) (github.LoginSession, error) {
	ghBin, err := s.resolveGHBin()
	if err != nil {
		return github.LoginSession{}, err
	}
	rawID, err := s.ids.New()
	if err != nil {
		return github.LoginSession{}, fmt.Errorf("generate login session id: %w", err)
	}
	loginID := rawID.String()
	now := s.clock.Now()
	session := github.LoginSession{
		ID:        loginID,
		Host:      host,
		Status:    github.LoginStatusStarting,
		CreatedAt: now,
		UpdatedAt: now,
	}

	s.loginMu.Lock()
	if existingID, busy := s.activeByHost[host]; busy && existingID != "" {
		s.loginMu.Unlock()
		return github.LoginSession{}, github.ErrGHLoginInProgress
	}
	sessionCtx, sessionCancel := context.WithTimeout(context.WithoutCancel(ctx), s.loginSessionTTL)
	entry := &activeLogin{session: session, cancel: sessionCancel, onUpdate: onUpdate}
	s.logins[loginID] = entry
	s.activeByHost[host] = loginID
	s.loginMu.Unlock()

	exit := make(ghExit, 1)
	handle, err := s.processes.Start(sessionCtx, &process.Spec{
		Path:  ghBin,
		Args:  args,
		Env:   buildGHEnv([]string{"GH_BROWSER=/usr/bin/true", "BROWSER=/usr/bin/true"}),
		Stdio: true,
	}, exit)
	if err != nil {
		sessionCancel()
		s.finishLogin(loginID, github.LoginStatusFailed, "", fmt.Sprintf("start gh login: %v", err))
		return github.LoginSession{}, fmt.Errorf("start gh login: %w: %w", github.ErrGHLoginFailed, err)
	}

	s.loginMu.Lock()
	entry.executionID = handle.ID
	s.loginMu.Unlock()

	// Unblock any "Press Enter to open browser" prompt on non-TTY stdin.
	if _, writeErr := io.WriteString(handle.Stdin, "\n"); writeErr != nil {
		s.logger.Debug("github login stdin newline ignored", "login_id", loginID, "err", writeErr)
	}
	closeQuietly(handle.Stdin)

	ready := make(chan github.LoginSession, 1)
	s.watchLoginProcess(sessionCtx, sessionCancel, loginID, handle, exit, ready)

	startupTimer := time.NewTimer(s.loginStartupTTL)
	defer startupTimer.Stop()

	select {
	case snap := <-ready:
		return snap, nil
	case <-startupTimer.C:
		snap, err := s.GetLoginSession(ctx, loginID)
		if err != nil {
			return github.LoginSession{}, err
		}
		return snap, nil
	case <-ctx.Done():
		return github.LoginSession{}, fmt.Errorf("await gh login startup: %w", ctx.Err())
	}
}

func (s *Service) watchLoginProcess(
	sessionCtx context.Context,
	sessionCancel func(),
	loginID string,
	handle process.Handle,
	exit ghExit,
	ready chan<- github.LoginSession,
) {
	lines := make(chan string, 64)
	pipesDone := make(chan struct{}, 2)

	readPipe := func(r io.ReadCloser) {
		defer closeQuietly(r)
		defer func() { pipesDone <- struct{}{} }()
		scanner := bufio.NewScanner(r)
		for scanner.Scan() {
			lines <- scanner.Text()
		}
	}
	safego.Go(func() { readPipe(handle.Stdout) }, func(v any) {
		s.logger.Warn("github login stdout panic", "login_id", loginID, "panic", safego.Recovered(v))
		pipesDone <- struct{}{}
	})
	safego.Go(func() { readPipe(handle.Stderr) }, func(v any) {
		s.logger.Warn("github login stderr panic", "login_id", loginID, "panic", safego.Recovered(v))
		pipesDone <- struct{}{}
	})

	safego.Go(func() {
		defer sessionCancel()
		s.driveLoginLifecycle(sessionCtx, loginID, handle.ID, lines, pipesDone, exit, ready)
	}, func(v any) {
		sessionCancel()
		s.finishLogin(loginID, github.LoginStatusFailed, "", safego.Recovered(v).Error())
	})
}

func (s *Service) driveLoginLifecycle(
	sessionCtx context.Context,
	loginID, executionID string,
	lines <-chan string,
	pipesDone <-chan struct{},
	exit ghExit,
	ready chan<- github.LoginSession,
) {
	var (
		code       string
		verifyURL  string
		notified   bool
		lastLines  []string
		openPipes  = 2
		exitStatus *process.ExitStatus
	)

	sendReady := func(snap github.LoginSession) {
		if notified {
			return
		}
		notified = true
		select {
		case ready <- snap:
		default:
		}
	}

	for openPipes > 0 || exitStatus == nil {
		select {
		case line := <-lines:
			lastLines = appendTail(lastLines, line, 6)
			code, verifyURL = s.captureDeviceFlowLine(line, code, verifyURL)
			if code != "" && verifyURL != "" && !notified {
				sendReady(s.markLoginAwaitingUser(loginID, code, verifyURL))
			}
		case <-pipesDone:
			openPipes--
		case st := <-exit:
			exitStatus = &st
			exit = nil
		case <-sessionCtx.Done():
			sendReady(s.handleLoginContextDone(sessionCtx, loginID, executionID))
			return
		}
	}

	sendReady(s.completeLoginLifecycle(sessionCtx, loginID, exitStatus, lastLines))
}

func (s *Service) handleLoginContextDone(sessionCtx context.Context, loginID, executionID string) github.LoginSession {
	if sigErr := s.processes.Signal(context.WithoutCancel(sessionCtx), executionID, syscall.SIGTERM); sigErr != nil {
		s.logger.Debug("github login cancel signal ignored", "login_id", loginID, "err", sigErr)
	}
	status := github.LoginStatusCancelled
	errMsg := "login cancelled"
	if errors.Is(sessionCtx.Err(), context.DeadlineExceeded) {
		status = github.LoginStatusTimedOut
		errMsg = "login timed out"
	}
	return s.finishLogin(loginID, status, "", errMsg)
}

func (s *Service) completeLoginLifecycle(
	sessionCtx context.Context,
	loginID string,
	exitStatus *process.ExitStatus,
	lastLines []string,
) github.LoginSession {
	if exitStatus != nil && exitStatus.Code == 0 && exitStatus.Signal == 0 {
		login := s.resolveLoggedInUser(sessionCtx, loginID)
		return s.finishLogin(loginID, github.LoginStatusCompleted, login, "")
	}
	errMsg := strings.TrimSpace(strings.Join(lastLines, " | "))
	if errMsg == "" {
		errMsg = "gh auth login exited with error"
	}
	return s.finishLogin(loginID, github.LoginStatusFailed, "", errMsg)
}

func (s *Service) captureDeviceFlowLine(line, code, verifyURL string) (string, string) {
	if code == "" {
		if m := s.codeRe.FindString(line); m != "" {
			code = m
		}
	}
	if verifyURL == "" {
		if m := s.urlRe.FindString(line); m != "" {
			verifyURL = strings.TrimRight(m, ".,;)")
		}
	}
	return code, verifyURL
}

func (s *Service) markLoginAwaitingUser(loginID, code, verifyURL string) github.LoginSession {
	s.loginMu.Lock()
	entry, ok := s.logins[loginID]
	if !ok {
		s.loginMu.Unlock()
		return github.LoginSession{}
	}
	entry.session.Status = github.LoginStatusAwaitingUser
	entry.session.OneTimeCode = code
	entry.session.VerificationURL = verifyURL
	entry.session.UpdatedAt = s.clock.Now()
	snap := entry.session
	cb := entry.onUpdate
	s.loginMu.Unlock()
	if cb != nil {
		cb(snap)
	}
	return snap
}

func (s *Service) finishLogin(loginID string, status github.LoginStatus, login, errMsg string) github.LoginSession {
	s.loginMu.Lock()
	entry, ok := s.logins[loginID]
	if !ok {
		s.loginMu.Unlock()
		return github.LoginSession{}
	}
	host := entry.session.Host
	if s.activeByHost[host] == loginID {
		delete(s.activeByHost, host)
	}
	entry.session.Status = status
	if login != "" {
		entry.session.Login = login
	}
	entry.session.ErrorMsg = errMsg
	entry.session.UpdatedAt = s.clock.Now()
	snap := entry.session
	cb := entry.onUpdate
	s.loginMu.Unlock()

	if status == github.LoginStatusCompleted {
		s.invalidateHostTokens(host)
	}
	if cb != nil {
		cb(snap)
	}
	return snap
}

func (s *Service) resolveLoggedInUser(ctx context.Context, loginID string) string {
	s.loginMu.Lock()
	entry, ok := s.logins[loginID]
	host := github.DefaultHost
	if ok {
		host = entry.session.Host
	}
	s.loginMu.Unlock()

	status, err := s.GetAuthStatus(context.WithoutCancel(ctx))
	if err != nil {
		return ""
	}
	for _, acct := range status.Accounts {
		if acct.Host == host && acct.Active {
			return acct.Login
		}
	}
	return ""
}

func joinScopes(scopes []string) string {
	cleaned := make([]string, 0, len(scopes))
	for _, sc := range scopes {
		if t := strings.TrimSpace(sc); t != "" {
			cleaned = append(cleaned, t)
		}
	}
	return strings.Join(cleaned, ",")
}

func appendTail(lines []string, line string, limit int) []string {
	t := strings.TrimSpace(line)
	if t == "" {
		return lines
	}
	lines = append(lines, t)
	if len(lines) > limit {
		return lines[len(lines)-limit:]
	}
	return lines
}

func closeQuietly(c io.Closer) {
	if c == nil {
		return
	}
	if err := c.Close(); err != nil {
		return
	}
}
