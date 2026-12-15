package runtimeimpl_test

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime/runtimeimpl"
	"github.com/chovy-ai/batonai/shared/handshake"
)

type fakeRegistry struct {
	mu           sync.Mutex
	failAttempts int
	reject       bool
	notFound     bool
	attempts     int
	statuses     []runtime.Status
	statusCh     chan runtime.Status
}

func newFakeRegistry() *fakeRegistry {
	return &fakeRegistry{statusCh: make(chan runtime.Status, 16)}
}

func (f *fakeRegistry) Register(_ context.Context, _, _ string, _ uint32, _ string) (string, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.attempts++
	if f.reject {
		return "", registry.ErrRejected
	}
	if f.notFound {
		return "", registry.ErrNotFound
	}
	if f.attempts <= f.failAttempts {
		return "", errors.New("temporary network error")
	}
	return "sbx-test-1", nil
}

func (f *fakeRegistry) ReportStatus(_ context.Context, status runtime.Status) error {
	f.mu.Lock()
	f.statuses = append(f.statuses, status)
	f.mu.Unlock()
	select {
	case f.statusCh <- status:
	default:
	}
	return nil
}

type fakeKind struct {
	startErr error
	startCh  chan struct{}
	idle     atomic.Bool
	drained  atomic.Bool
	stopped  atomic.Bool
}

func (k *fakeKind) Name() string { return "agent" }

func (k *fakeKind) Start(ctx context.Context) error {
	if k.startCh != nil {
		select {
		case <-k.startCh:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return k.startErr
}

func (k *fakeKind) Status() runtime.Status {
	return runtime.Status{Status: runtime.StatusRunning, Idle: k.idle.Load()}
}

func (k *fakeKind) Routes() []runtime.Route { return nil }

func (k *fakeKind) Drain(_ context.Context) error {
	k.drained.Store(true)
	return nil
}

func (k *fakeKind) Stop(_ context.Context) error {
	k.stopped.Store(true)
	return nil
}

type stubServer struct {
	ctrl   httpserver.Controller
	closed atomic.Bool
}

func (s *stubServer) Start(_ context.Context) error { return nil }
func (s *stubServer) Addr() string                  { return "127.0.0.1:18080" }
func (s *stubServer) Close(_ context.Context) error {
	s.closed.Store(true)
	return nil
}

func TestRunnerLifecycleAndRetry(t *testing.T) {
	t.Parallel()

	reg := newFakeRegistry()
	reg.failAttempts = 2
	kind := &fakeKind{startCh: make(chan struct{})}
	ctrlCh := make(chan httpserver.Controller, 1)

	runner := runtimeimpl.New(kind, reg, func(ctrl httpserver.Controller, _ []runtime.Route) httpserver.Server {
		ctrlCh <- ctrl
		return &stubServer{ctrl: ctrl}
	}, nil, runtimeimpl.Options{
		Version: "v-test",
		Backoff: func(int) time.Duration { return 5 * time.Millisecond },
	})

	runErrCh := make(chan error, 1)
	go func() { runErrCh <- runner.Run(t.Context()) }()

	ctrl := <-ctrlCh

	// While kind.Start is blocked, GetStatus must immediately report starting (§9.11.7).
	_, _, _, st := ctrl.GetStatus()
	if st.Status != runtime.StatusStarting || ctrl.IsReady() {
		t.Fatalf("status = %+v ready=%v, want starting/false", st, ctrl.IsReady())
	}

	// Unblock kind.Start -> expect running status reported after registration retries succeed.
	close(kind.startCh)
	waitForStatus(t, reg.statusCh, func(st runtime.Status) bool {
		return st.Status == runtime.StatusRunning && !st.Idle
	})
	if !ctrl.IsReady() {
		t.Fatal("expected controller to be ready once running")
	}

	// Drain and notify idle -> expect idle reported.
	if err := ctrl.Drain(t.Context()); err != nil {
		t.Fatal(err)
	}
	kind.idle.Store(true)
	runner.NotifyStatusChange()
	waitForStatus(t, reg.statusCh, func(st runtime.Status) bool {
		return st.Status == runtime.StatusRunning && st.Idle
	})

	// Shutdown -> clean exit and kind.Stop called.
	if err := ctrl.Shutdown(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err := <-runErrCh; err != nil {
		t.Fatalf("Runner.Run returned error after Shutdown: %v", err)
	}
	if !kind.stopped.Load() || !kind.drained.Load() {
		t.Fatalf("expected kind drained and stopped; drained=%v stopped=%v", kind.drained.Load(), kind.stopped.Load())
	}
}

func TestRunnerRegistrationRejectionExits(t *testing.T) {
	t.Parallel()

	reg := newFakeRegistry()
	reg.reject = true
	kind := &fakeKind{}

	runner := runtimeimpl.New(kind, reg, func(ctrl httpserver.Controller, _ []runtime.Route) httpserver.Server {
		return &stubServer{ctrl: ctrl}
	}, nil, runtimeimpl.Options{
		Version: "v-test",
		Backoff: func(int) time.Duration { return 5 * time.Millisecond },
	})

	if err := runner.Run(t.Context()); err == nil {
		t.Fatal("expected error when server rejects registration")
	}
	waitForStatus(t, reg.statusCh, func(st runtime.Status) bool {
		return st.Status == runtime.StatusFailed && st.Reason == "registration_rejected"
	})
}

func TestRunnerKindStartFailureKeepsHTTPAlive(t *testing.T) {
	t.Parallel()

	reg := newFakeRegistry()
	kind := &fakeKind{startErr: &handshake.ProcessError{Reason: handshake.DBCorrupted, Err: errors.New("corrupt")}}
	srvCh := make(chan *stubServer, 1)

	runner := runtimeimpl.New(kind, reg, func(ctrl httpserver.Controller, _ []runtime.Route) httpserver.Server {
		s := &stubServer{ctrl: ctrl}
		srvCh <- s
		return s
	}, nil, runtimeimpl.Options{
		Version: "v-test",
		Backoff: func(int) time.Duration { return 5 * time.Millisecond },
	})

	runErrCh := make(chan error, 1)
	go func() { runErrCh <- runner.Run(t.Context()) }()

	srv := <-srvCh
	waitForStatus(t, reg.statusCh, func(st runtime.Status) bool {
		return st.Status == runtime.StatusFailed && st.Reason == string(handshake.DBCorrupted)
	})

	// HTTP server must stay open so server can query GetStatus and inspect failure reason (§9.11.7).
	if srv.closed.Load() {
		t.Fatal("HTTP server should stay open after kind start failure")
	}
	_, _, _, st := srv.ctrl.GetStatus()
	if st.Status != runtime.StatusFailed || st.Reason != string(handshake.DBCorrupted) || srv.ctrl.IsReady() {
		t.Fatalf("unexpected failed GetStatus: %+v ready=%v", st, srv.ctrl.IsReady())
	}

	if err := srv.ctrl.Shutdown(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err := <-runErrCh; err != nil {
		t.Fatalf("Runner.Run error after shutdown: %v", err)
	}
	if !srv.closed.Load() {
		t.Fatal("expected HTTP server to close on Shutdown")
	}
}

func TestRunnerStopsAfterNotFoundGraceExpires(t *testing.T) {
	t.Parallel()

	reg := newFakeRegistry()
	reg.notFound = true
	kind := &fakeKind{}
	runner := runtimeimpl.New(kind, reg, func(ctrl httpserver.Controller, _ []runtime.Route) httpserver.Server {
		return &stubServer{ctrl: ctrl}
	}, nil, runtimeimpl.Options{
		Version:       "v-test",
		NotFoundGrace: 20 * time.Millisecond,
		Backoff:       func(int) time.Duration { return 5 * time.Millisecond },
	})

	err := runner.Run(t.Context())
	if err == nil {
		t.Fatal("expected fatal error after NotFoundGrace expired")
	}
	var procErr *handshake.ProcessError
	if !errors.As(err, &procErr) || procErr.Reason != handshake.RuntimeUnrecoverable {
		t.Fatalf("expected RuntimeUnrecoverable ProcessError, got %v", err)
	}
	reg.mu.Lock()
	attempts := reg.attempts
	reg.mu.Unlock()
	if attempts < 2 {
		t.Fatalf("expected at least 2 attempts before grace expiry, got %d", attempts)
	}
}

func waitForStatus(t *testing.T, ch <-chan runtime.Status, match func(runtime.Status) bool) {
	t.Helper()
	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()
	for {
		select {
		case st := <-ch:
			if match(st) {
				return
			}
		case <-timer.C:
			t.Fatal("timed out waiting for expected status report")
		}
	}
}
