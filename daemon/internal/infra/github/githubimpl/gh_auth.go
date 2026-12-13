package githubimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strings"
	"syscall"

	"github.com/chovy-ai/batonai/daemon/internal/infra/github"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const maxGHOutputBytes = 1 << 20

type ghExit chan process.ExitStatus

func (done ghExit) OnExit(_ context.Context, _ string, result process.ExitStatus) error {
	done <- result
	return nil
}

type ghChunk struct {
	data []byte
	err  error
}

type ghResult struct {
	stdout   string
	stderr   string
	exitCode int
}

// GetAuthStatus inspects local gh CLI availability and authenticated accounts across all hosts.
func (s *Service) GetAuthStatus(ctx context.Context) (github.AuthStatus, error) {
	if store.InWriteTx(ctx) {
		return github.AuthStatus{}, store.ErrInWriteTx
	}
	ghBin, ok := s.lookupGHBin()
	if !ok {
		return github.AuthStatus{Installed: false}, nil
	}
	version := s.probeGHVersion(ctx, ghBin)
	res, err := s.runGH(ctx, ghBin, "", nil, "auth", "status", "--json", "hosts")
	if err != nil {
		return github.AuthStatus{}, fmt.Errorf("run gh auth status: %w: %w", github.ErrGHCLIFailed, err)
	}
	if res.exitCode == 0 {
		accounts, parseErr := parseGHAuthStatusJSON(res.stdout)
		if parseErr == nil {
			return github.AuthStatus{Installed: true, GHVersion: version, Accounts: accounts}, nil
		}
	}
	// Fallback for older gh versions without `--json hosts`.
	textRes, textErr := s.runGH(ctx, ghBin, "", nil, "auth", "status")
	if textErr != nil {
		return github.AuthStatus{}, fmt.Errorf("run gh auth status fallback: %w: %w", github.ErrGHCLIFailed, textErr)
	}
	accounts := parseGHAuthStatusText(textRes.stdout + "\n" + textRes.stderr)
	return github.AuthStatus{Installed: true, GHVersion: version, Accounts: accounts}, nil
}

// LoginWithToken authenticates a host by passing a personal access token to `gh auth login --with-token`.
func (s *Service) LoginWithToken(ctx context.Context, host, token string) (github.AuthStatus, error) {
	if store.InWriteTx(ctx) {
		return github.AuthStatus{}, store.ErrInWriteTx
	}
	host = normalizeHost(host)
	token = strings.TrimSpace(token)
	if token == "" {
		return github.AuthStatus{}, fmt.Errorf("empty github token: %w", github.ErrGHLoginFailed)
	}
	ghBin, err := s.resolveGHBin()
	if err != nil {
		return github.AuthStatus{}, err
	}
	res, err := s.runGH(ctx, ghBin, token+"\n", nil, "auth", "login", "--hostname", host, "--git-protocol", "https", "--with-token")
	if err != nil {
		return github.AuthStatus{}, fmt.Errorf("login with token: %w: %w", github.ErrGHLoginFailed, err)
	}
	if res.exitCode != 0 {
		return github.AuthStatus{}, fmt.Errorf("gh auth login --with-token failed: %s: %w", sanitizeOutput(res.stderr, token), github.ErrGHLoginFailed)
	}
	s.invalidateHostTokens(host)
	return s.GetAuthStatus(ctx)
}

// SwitchAccount changes the active gh account for the given host.
func (s *Service) SwitchAccount(ctx context.Context, host, login string) (github.AuthStatus, error) {
	if store.InWriteTx(ctx) {
		return github.AuthStatus{}, store.ErrInWriteTx
	}
	host = normalizeHost(host)
	login = strings.TrimSpace(login)
	ghBin, err := s.resolveGHBin()
	if err != nil {
		return github.AuthStatus{}, err
	}
	args := []string{"auth", "switch", "--hostname", host}
	if login != "" {
		args = append(args, "--user", login)
	}
	res, err := s.runGH(ctx, ghBin, "", nil, args...)
	if err != nil {
		return github.AuthStatus{}, fmt.Errorf("switch gh account: %w: %w", github.ErrGHCLIFailed, err)
	}
	if res.exitCode != 0 {
		return github.AuthStatus{}, fmt.Errorf("gh auth switch failed: %s: %w", strings.TrimSpace(res.stderr), github.ErrGHCLIFailed)
	}
	s.invalidateHostTokens(host)
	return s.GetAuthStatus(ctx)
}

// Logout signs out an account on the given host via `gh auth logout`.
func (s *Service) Logout(ctx context.Context, host, login string) (github.AuthStatus, error) {
	if store.InWriteTx(ctx) {
		return github.AuthStatus{}, store.ErrInWriteTx
	}
	host = normalizeHost(host)
	login = strings.TrimSpace(login)
	ghBin, err := s.resolveGHBin()
	if err != nil {
		return github.AuthStatus{}, err
	}
	args := []string{"auth", "logout", "--hostname", host}
	if login != "" {
		args = append(args, "--user", login)
	}
	res, err := s.runGH(ctx, ghBin, "Y\n", nil, args...)
	if err != nil {
		return github.AuthStatus{}, fmt.Errorf("logout gh account: %w: %w", github.ErrGHCLIFailed, err)
	}
	if res.exitCode != 0 {
		return github.AuthStatus{}, fmt.Errorf("gh auth logout failed: %s: %w", strings.TrimSpace(res.stderr), github.ErrGHCLIFailed)
	}
	s.invalidateHostTokens(host)
	return s.GetAuthStatus(ctx)
}

func (s *Service) lookupGHBin() (string, bool) {
	if s.ghBinOverride != "" {
		return s.ghBinOverride, true
	}
	bin, err := proc.LookPath("gh")
	if err != nil {
		return "", false
	}
	return bin, true
}

func (s *Service) resolveGHBin() (string, error) {
	if s.ghBinOverride != "" {
		return s.ghBinOverride, nil
	}
	bin, err := proc.LookPath("gh")
	if err != nil {
		return "", fmt.Errorf("locate gh binary: %w: %w", github.ErrGHNotInstalled, err)
	}
	return bin, nil
}

func (s *Service) probeGHVersion(ctx context.Context, ghBin string) string {
	res, err := s.runGH(ctx, ghBin, "", nil, "--version")
	if err != nil || res.exitCode != 0 {
		return ""
	}
	firstLine, _, _ := strings.Cut(strings.TrimSpace(res.stdout), "\n")
	fields := strings.Fields(firstLine)
	if len(fields) >= 3 && fields[0] == "gh" && fields[1] == "version" {
		return fields[2]
	}
	return strings.TrimSpace(firstLine)
}

func (s *Service) tokenFor(ctx context.Context, host, login string, forceRefresh bool) (string, error) {
	host = normalizeHost(host)
	login = strings.TrimSpace(login)
	key := tokenCacheKey(host, login)
	now := s.clock.Now()

	s.tokenMu.Lock()
	if !forceRefresh {
		if entry, ok := s.tokens[key]; ok && now.Before(entry.expiresAt) {
			s.tokenMu.Unlock()
			return entry.token, nil
		}
	} else {
		delete(s.tokens, key)
	}
	if flight, ok := s.tokenFlight[key]; ok {
		s.tokenMu.Unlock()
		select {
		case <-flight.done:
			return flight.token, flight.err
		case <-ctx.Done():
			return "", fmt.Errorf("wait for github token: %w", ctx.Err())
		}
	}
	flight := &tokenInFlight{done: make(chan struct{})}
	s.tokenFlight[key] = flight
	s.tokenMu.Unlock()

	token, err := s.fetchTokenFromGH(ctx, host, login)
	s.tokenMu.Lock()
	if err == nil {
		s.tokens[key] = tokenEntry{token: token, expiresAt: s.clock.Now().Add(defaultTokenTTL)}
	}
	flight.token = token
	flight.err = err
	close(flight.done)
	delete(s.tokenFlight, key)
	s.tokenMu.Unlock()
	return token, err
}

func (s *Service) fetchTokenFromGH(ctx context.Context, host, login string) (string, error) {
	ghBin, err := s.resolveGHBin()
	if err != nil {
		return "", err
	}
	args := []string{"auth", "token", "--hostname", host}
	if login != "" {
		args = append(args, "--user", login)
	}
	res, err := s.runGH(ctx, ghBin, "", nil, args...)
	if err != nil {
		return "", fmt.Errorf("run gh auth token: %w: %w", github.ErrGHCLIFailed, err)
	}
	if res.exitCode != 0 {
		if login != "" && strings.Contains(res.stderr, "unknown flag: --user") {
			res, err = s.runGH(ctx, ghBin, "", nil, "auth", "token", "--hostname", host)
			if err != nil {
				return "", fmt.Errorf("run gh auth token fallback: %w: %w", github.ErrGHCLIFailed, err)
			}
		}
	}
	if res.exitCode != 0 {
		msg := strings.TrimSpace(res.stderr)
		if isUnauthenticatedMsg(msg) {
			return "", fmt.Errorf("gh auth token (%s): %s: %w", host, msg, github.ErrGHNotAuthenticated)
		}
		return "", fmt.Errorf("gh auth token (%s): %s: %w", host, msg, github.ErrGHCLIFailed)
	}
	token := strings.TrimSpace(res.stdout)
	if token == "" {
		return "", fmt.Errorf("empty token returned by gh for %s: %w", host, github.ErrGHNotAuthenticated)
	}
	return token, nil
}

func (s *Service) invalidateHostTokens(host string) {
	prefix := normalizeHost(host) + "\x00"
	s.tokenMu.Lock()
	for k := range s.tokens {
		if strings.HasPrefix(k, prefix) {
			delete(s.tokens, k)
		}
	}
	s.tokenMu.Unlock()
}

func (s *Service) runGH(ctx context.Context, ghBin, stdinData string, extraEnv []string, args ...string) (ghResult, error) {
	cmdCtx, cancel := context.WithTimeout(ctx, defaultGHTimeout)
	defer cancel()

	exit := make(ghExit, 1)
	handle, err := s.processes.Start(cmdCtx, &process.Spec{
		Path:  ghBin,
		Args:  args,
		Env:   buildGHEnv(extraEnv),
		Stdio: true,
	}, exit)
	if err != nil {
		return ghResult{}, fmt.Errorf("start gh %v: %w", args, err)
	}
	if stdinData != "" {
		if _, writeErr := io.WriteString(handle.Stdin, stdinData); writeErr != nil {
			killErr := s.processes.Signal(context.WithoutCancel(cmdCtx), handle.ID, syscall.SIGKILL)
			return ghResult{}, errors.Join(writeErr, handle.Stdin.Close(), handle.Stdout.Close(), handle.Stderr.Close(), killErr)
		}
	}
	if closeErr := handle.Stdin.Close(); closeErr != nil {
		killErr := s.processes.Signal(context.WithoutCancel(cmdCtx), handle.ID, syscall.SIGKILL)
		return ghResult{}, errors.Join(closeErr, handle.Stdout.Close(), handle.Stderr.Close(), killErr)
	}

	outCh := make(chan ghChunk, 1)
	errCh := make(chan ghChunk, 1)
	safego.Go(func() {
		body, readErr := io.ReadAll(io.LimitReader(handle.Stdout, maxGHOutputBytes))
		outCh <- ghChunk{data: body, err: errors.Join(readErr, handle.Stdout.Close())}
	}, func(v any) { outCh <- ghChunk{err: safego.Recovered(v)} })
	safego.Go(func() {
		body, readErr := io.ReadAll(io.LimitReader(handle.Stderr, maxGHOutputBytes))
		errCh <- ghChunk{data: body, err: errors.Join(readErr, handle.Stderr.Close())}
	}, func(v any) { errCh <- ghChunk{err: safego.Recovered(v)} })

	var outData, errData ghChunk
	select {
	case outData = <-outCh:
	case <-cmdCtx.Done():
		return ghResult{}, s.stopGH(cmdCtx, handle.ID)
	}
	select {
	case errData = <-errCh:
	case <-cmdCtx.Done():
		return ghResult{}, s.stopGH(cmdCtx, handle.ID)
	}
	select {
	case status := <-exit:
		if readErr := errors.Join(outData.err, errData.err); readErr != nil {
			return ghResult{}, fmt.Errorf("read gh output: %w", readErr)
		}
		if status.Signal != 0 {
			return ghResult{stdout: string(outData.data), stderr: string(errData.data), exitCode: -1},
				fmt.Errorf("gh terminated by signal %d", status.Signal)
		}
		return ghResult{stdout: string(outData.data), stderr: string(errData.data), exitCode: status.Code}, nil
	case <-cmdCtx.Done():
		return ghResult{}, s.stopGH(cmdCtx, handle.ID)
	}
}

func (s *Service) stopGH(ctx context.Context, id string) error {
	return fmt.Errorf("stop gh command: %w", errors.Join(ctx.Err(), s.processes.Signal(context.WithoutCancel(ctx), id, syscall.SIGKILL)))
}

func buildGHEnv(extra []string) []string {
	env := make([]string, 0, len(os.Environ())+len(extra)+2)
	for _, entry := range os.Environ() {
		if strings.HasPrefix(entry, "GH_PAGER=") || strings.HasPrefix(entry, "NO_COLOR=") {
			continue
		}
		env = append(env, entry)
	}
	env = append(env, "GH_PAGER=", "NO_COLOR=1")
	env = append(env, extra...)
	return env
}

func tokenCacheKey(host, login string) string {
	return normalizeHost(host) + "\x00" + strings.ToLower(strings.TrimSpace(login))
}

func normalizeHost(host string) string {
	h := strings.TrimSpace(strings.ToLower(host))
	h = strings.TrimPrefix(h, "https://")
	h = strings.TrimPrefix(h, "http://")
	h = strings.TrimRight(h, "/")
	if h == "" {
		return github.DefaultHost
	}
	return h
}

func isUnauthenticatedMsg(msg string) bool {
	lower := strings.ToLower(msg)
	return strings.Contains(lower, "no oauth token") ||
		strings.Contains(lower, "not logged") ||
		strings.Contains(lower, "no token found") ||
		strings.Contains(lower, "to get started with github cli")
}

func sanitizeOutput(msg, secret string) string {
	trimmed := strings.TrimSpace(msg)
	if secret != "" {
		trimmed = strings.ReplaceAll(trimmed, secret, "[redacted]")
	}
	return trimmed
}

type ghAuthStatusJSON struct {
	Hosts map[string][]struct {
		State       string `json:"state"`
		Active      bool   `json:"active"`
		Host        string `json:"host"`
		Login       string `json:"login"`
		TokenSource string `json:"tokenSource"`
		Scopes      string `json:"scopes"`
		GitProtocol string `json:"gitProtocol"`
	} `json:"hosts"`
}

func parseGHAuthStatusJSON(raw string) ([]github.AuthAccount, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return nil, nil
	}
	var payload ghAuthStatusJSON
	if err := json.Unmarshal([]byte(trimmed), &payload); err != nil {
		return nil, fmt.Errorf("parse gh auth status json: %w", err)
	}
	hosts := make([]string, 0, len(payload.Hosts))
	for h := range payload.Hosts {
		hosts = append(hosts, h)
	}
	slices.Sort(hosts)
	out := make([]github.AuthAccount, 0)
	for _, h := range hosts {
		for _, acct := range payload.Hosts[h] {
			host := acct.Host
			if host == "" {
				host = h
			}
			status := strings.ToLower(strings.TrimSpace(acct.State))
			if status == "success" || status == "active" {
				status = "logged_in"
			}
			out = append(out, github.AuthAccount{
				Host:        normalizeHost(host),
				Login:       acct.Login,
				Active:      acct.Active,
				Status:      status,
				GitProtocol: acct.GitProtocol,
				Scopes:      splitScopes(acct.Scopes),
				TokenSource: acct.TokenSource,
			})
		}
	}
	return out, nil
}

func parseGHAuthStatusText(raw string) []github.AuthAccount {
	var accounts []github.AuthAccount
	currentHost := ""
	for line := range strings.SplitSeq(raw, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" {
			continue
		}
		if !strings.HasPrefix(line, " ") && !strings.HasPrefix(line, "\t") && strings.Contains(trimmed, ".") && !strings.Contains(trimmed, " ") {
			currentHost = normalizeHost(trimmed)
			continue
		}
		if currentHost == "" {
			continue
		}
		if _, rest, found := strings.Cut(trimmed, "Logged in to "); found {
			if _, after, ok := strings.Cut(rest, " account "); ok {
				login, _, _ := strings.Cut(after, " ")
				accounts = append(accounts, github.AuthAccount{
					Host:   currentHost,
					Login:  strings.TrimSpace(login),
					Active: true,
					Status: "logged_in",
				})
			}
		}
	}
	return accounts
}

func splitScopes(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		s := strings.Trim(strings.TrimSpace(p), "'\"")
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}
