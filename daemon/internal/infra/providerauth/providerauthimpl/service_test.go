package providerauthimpl

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providerauth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type fakeProcManager struct {
	mu      sync.Mutex
	onStart func(spec *process.Spec, sink process.Sink) (process.Handle, error)
	signals []process.Signal
}

func (m *fakeProcManager) Start(_ context.Context, spec *process.Spec, sink process.Sink) (process.Handle, error) {
	return m.onStart(spec, sink)
}

func (m *fakeProcManager) Signal(_ context.Context, _ string, sig process.Signal) error {
	m.mu.Lock()
	m.signals = append(m.signals, sig)
	m.mu.Unlock()
	return nil
}

type fakeProc struct {
	handle process.Handle
	inRead *io.PipeReader
	outW   *io.PipeWriter
	errW   *io.PipeWriter
	sink   process.Sink
}

func newFakeProc(id string, sink process.Sink) *fakeProc {
	inR, inW := io.Pipe()
	outR, outW := io.Pipe()
	errR, errW := io.Pipe()
	return &fakeProc{
		handle: process.Handle{ID: id, Stdin: inW, Stdout: outR, Stderr: errR},
		inRead: inR, outW: outW, errW: errW, sink: sink,
	}
}

func (p *fakeProc) finish(ctx context.Context, t *testing.T, code int) {
	t.Helper()
	if err := p.outW.Close(); err != nil {
		t.Errorf("close stdout: %v", err)
	}
	if err := p.errW.Close(); err != nil {
		t.Errorf("close stderr: %v", err)
	}
	if err := p.sink.OnExit(ctx, p.handle.ID, process.ExitStatus{Code: code}); err != nil {
		t.Errorf("on exit: %v", err)
	}
}

func TestCodexDeviceLoginFlow(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	var loginProc *fakeProc
	pm := &fakeProcManager{
		onStart: func(spec *process.Spec, sink process.Sink) (process.Handle, error) {
			if len(spec.Args) >= 2 && spec.Args[0] == "login" && spec.Args[1] == "status" {
				p := newFakeProc("status-1", sink)
				go func() {
					if _, err := io.WriteString(p.outW, "Logged in as test@example.com\n"); err != nil {
						t.Errorf("write status: %v", err)
					}
					p.finish(ctx, t, 0)
				}()
				return p.handle, nil
			}
			loginProc = newFakeProc("login-1", sink)
			go func() {
				if _, err := io.WriteString(loginProc.outW, "Open https://auth.openai.com/device and enter code ABCD-1234\n"); err != nil {
					t.Errorf("write prompt: %v", err)
				}
			}()
			return loginProc.handle, nil
		},
	}

	svc := New(pm, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler), Options{
		LookPath:   func(name string) (string, error) { return "/usr/local/bin/" + name, nil },
		StartupTTL: 2 * time.Second,
		SessionTTL: 10 * time.Second,
	})

	updates := make(chan providerauth.LoginSession, 8)
	sess, err := svc.StartLogin(ctx, "codex", func(s providerauth.LoginSession) {
		updates <- s
	})
	if err != nil {
		t.Fatalf("StartLogin: %v", err)
	}
	if sess.Status != providerauth.LoginStatusAwaitingUser {
		t.Fatalf("status = %q, want awaiting_user", sess.Status)
	}
	if sess.VerificationURL != "https://auth.openai.com/device" || sess.OneTimeCode != "ABCD-1234" {
		t.Fatalf("got url=%q code=%q", sess.VerificationURL, sess.OneTimeCode)
	}
	if svc.ActiveLoginCount() != 1 {
		t.Fatalf("ActiveLoginCount = %d, want 1", svc.ActiveLoginCount())
	}

	if _, err := svc.StartLogin(ctx, "codex", nil); !errors.Is(err, providerauth.ErrLoginInProgress) {
		t.Fatalf("concurrent StartLogin err = %v, want ErrLoginInProgress", err)
	}

	readCode := readStdinAsync(t, loginProc.inRead)
	if _, err := svc.SubmitAuthCode(ctx, sess.ID, "secret-code"); err != nil {
		t.Fatalf("SubmitAuthCode: %v", err)
	}
	if got := <-readCode; strings.TrimSpace(got) != "secret-code" {
		t.Fatalf("stdin got %q, want secret-code", got)
	}

	loginProc.finish(ctx, t, 0)
	waitForStatus(ctx, t, svc, sess.ID, providerauth.LoginStatusCompleted)
	if svc.ActiveLoginCount() != 0 {
		t.Fatalf("ActiveLoginCount = %d, want 0", svc.ActiveLoginCount())
	}
}

func TestObserveLoginLineStripsANSI(t *testing.T) {
	t.Parallel()
	svc := New(nil, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler), Options{})
	entry := &activeLogin{
		session: providerauth.LoginSession{Status: providerauth.LoginStatusStarting},
		ready:   make(chan struct{}),
	}
	svc.observeLoginLine(entry, "Open \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m")
	svc.observeLoginLine(entry, "Enter code: \x1b[1;94mWXYZ-56789\x1b[0m")
	snap := entry.snapshot()
	if snap.VerificationURL != "https://auth.openai.com/codex/device" {
		t.Fatalf("VerificationURL = %q, want clean URL without ANSI", snap.VerificationURL)
	}
	if snap.OneTimeCode != "WXYZ-56789" {
		t.Fatalf("OneTimeCode = %q, want WXYZ-56789", snap.OneTimeCode)
	}
}

func TestAntigravityStatusAndLogin(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	var loginProc *fakeProc
	pm := &fakeProcManager{
		onStart: func(spec *process.Spec, sink process.Sink) (process.Handle, error) {
			if spec.Path != "/usr/local/bin/agy" {
				t.Errorf("unexpected binary %q", spec.Path)
			}
			switch strings.Join(spec.Args, " ") {
			case "login --status":
				return startFakeLineProc(ctx, t, "status-agy", sink, "Signed in as user@example.com (Google OAuth).\n", true).handle, nil
			case "login --no-browser":
				loginProc = startFakeLineProc(ctx, t, "login-agy", sink, "Open this URL:\n  https://accounts.google.com/o/oauth2/auth?code_challenge=abc\n", false)
				return loginProc.handle, nil
			default:
				t.Errorf("unexpected args %v", spec.Args)
				return process.Handle{}, errors.New("unexpected args")
			}
		},
	}

	svc := New(pm, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler), Options{
		LookPath:   func(name string) (string, error) { return "/usr/local/bin/" + name, nil },
		StartupTTL: 2 * time.Second,
		SessionTTL: 10 * time.Second,
	})

	accounts, err := svc.GetAuthStatus(ctx, "antigravity")
	if err != nil {
		t.Fatalf("GetAuthStatus: %v", err)
	}
	if len(accounts) != 1 || !accounts[0].LoggedIn || accounts[0].Account != "user@example.com" {
		t.Fatalf("unexpected accounts: %+v", accounts)
	}

	sess, err := svc.StartLogin(ctx, "antigravity", nil)
	if err != nil {
		t.Fatalf("StartLogin: %v", err)
	}
	if sess.VerificationURL != "https://accounts.google.com/o/oauth2/auth?code_challenge=abc" {
		t.Fatalf("VerificationURL = %q", sess.VerificationURL)
	}
	loginProc.finish(ctx, t, 0)
	waitForStatus(ctx, t, svc, sess.ID, providerauth.LoginStatusCompleted)
}

func startFakeLineProc(ctx context.Context, t *testing.T, id string, sink process.Sink, line string, autoFinish bool) *fakeProc {
	t.Helper()
	p := newFakeProc(id, sink)
	go func() {
		if _, err := io.WriteString(p.outW, line); err != nil {
			t.Errorf("write %s: %v", id, err)
		}
		if autoFinish {
			p.finish(ctx, t, 0)
		}
	}()
	return p
}

func readStdinAsync(t *testing.T, r io.Reader) <-chan string {
	t.Helper()
	ch := make(chan string, 1)
	go func() {
		buf := make([]byte, 32)
		n, err := r.Read(buf)
		if err != nil && !errors.Is(err, io.EOF) {
			t.Errorf("read stdin: %v", err)
		}
		ch <- string(buf[:n])
	}()
	return ch
}

func waitForStatus(ctx context.Context, t *testing.T, svc *Service, id string, want providerauth.LoginStatus) {
	t.Helper()
	deadline := time.After(2 * time.Second)
	for {
		cur, err := svc.GetLoginSession(ctx, id)
		if err != nil {
			t.Fatalf("GetLoginSession: %v", err)
		}
		if cur.Status == want {
			return
		}
		select {
		case <-deadline:
			t.Fatalf("timed out waiting for status %q, got %q", want, cur.Status)
		case <-time.After(10 * time.Millisecond):
		}
	}
}
