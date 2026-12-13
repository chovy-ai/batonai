package agentrunimpl

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	forkTimeout       = 2 * time.Minute
	deliveryQueueSize = 256
)

// errForkTimeout cancels a fork that did not report a native reference in time.
var errForkTimeout = errors.New("fork did not finish within 2 minutes")

// session is one daemon session. Fields after mu's comment are guarded by Manager.mu.
type session struct {
	id       string
	adapter  adapterkit.Adapter
	delivery *delivery
	ctx      context.Context // carries trace values; canceled after shutdown
	cancel   context.CancelFunc
	op       chan struct{} // capacity 1: serialises opening the connection with Send and SetPermissionMode

	// Guarded by Manager.mu.
	spec       agentrun.Spec          // NativeRef and Permission follow the latest values
	fork       *adapterkit.ForkSource // set until the fork reports session.updated
	conn       adapterkit.Conn
	retiring   adapterkit.Conn // closed before a provider configuration change can take effect
	connection uint64          // guards against callbacks from a replaced connection
	launch     [32]byte
	cancelOpen context.CancelCauseFunc
	busy       bool
	tasks      map[string]bool
	seq        uint64 // turn generation, for interrupt escalation
	lastUsed   time.Time
	turned     bool // a turn has completed on the current connection
	closed     bool
}

// lock takes the session's operation lock, giving up when ctx ends. A successful lock must be
// released with unlock.
func (s *session) lock(ctx context.Context) error {
	select {
	case s.op <- struct{}{}:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for session: %w", context.Cause(ctx))
	}
}

func (s *session) unlock() { <-s.op }

// open registers a session and opens its connection in the background, so Start and Fork
// return at once; an open failure is delivered as session.failed.
func (m *Manager) open(ctx context.Context, in *agentrun.Spec, fork *adapterkit.ForkSource, sink agentrun.Sink) (string, error) {
	spec := *in // the session keeps its own copy; defaults are filled in below
	a, err := m.adapter(spec.Provider)
	if err != nil {
		return "", err
	}
	if spec.PermissionMode == "" {
		spec.PermissionMode = agentrun.PermissionModeDefault
	}
	if err := validPermission(spec.PermissionMode); err != nil {
		return "", fmt.Errorf("open %s session: %w", spec.Provider, err)
	}
	if err := m.cache.validate(&spec); err != nil {
		return "", fmt.Errorf("open %s session: %w", spec.Provider, err)
	}
	spec.Launch, err = m.inheritMCPServers(ctx, &spec, spec.Launch)
	if err != nil {
		return "", err
	}
	launch, err := launchFingerprint(spec.Launch)
	if err != nil {
		return "", err
	}
	uid, err := m.ids.New()
	if err != nil {
		return "", fmt.Errorf("generate session id: %w", err)
	}
	sctx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	s := &session{
		id: uid.String(), adapter: a, ctx: sctx, cancel: cancel,
		spec: spec, fork: fork, launch: launch, lastUsed: m.clock.Now(), op: make(chan struct{}, 1),
	}
	s.delivery = newDelivery(sctx, m.clock, sink, deliveryQueueSize, m.logger.With("session_id", s.id), func(err error) {
		m.failSession(sctx, s, err)
	})
	m.mu.Lock()
	if m.stopped {
		m.mu.Unlock()
		s.delivery.abort()
		cancel()
		return "", fmt.Errorf("open %s session: %w: daemon is stopping", spec.Provider, agentrun.ErrUnavailable)
	}
	m.sessions[s.id] = s
	m.mu.Unlock()
	safego.Go(func() { m.openInBackground(s) }, func(recovered any) {
		m.exitSession(s, agentrun.FailureProtocol, fmt.Errorf("open session: %w", safego.Recovered(recovered)))
	})
	return s.id, nil
}

func (m *Manager) openInBackground(s *session) {
	if err := s.lock(s.ctx); err != nil {
		return // the session closed before it opened
	}
	defer s.unlock()
	if _, err := m.ensureConn(s.ctx, s); err != nil {
		m.logger.WarnContext(s.ctx, "open agent session failed", "session_id", s.id, "error", err)
	}
}

// ensureConn returns the session's connection, opening it from the latest NativeRef when the
// session is new, reaped or exited. The caller holds the session lock. Failures are also
// delivered as session.failed. The open keeps ctx's values but not its cancellation, so a
// canceled caller does not abort an open the session shares; shutdown cancels it through cancelOpen.
func (m *Manager) ensureConn(ctx context.Context, s *session) (adapterkit.Conn, error) {
	m.mu.Lock()
	if s.closed {
		m.mu.Unlock()
		return nil, agentrun.ErrUnknownSession
	}
	if s.conn != nil {
		c := s.conn
		m.mu.Unlock()
		return c, nil
	}
	spec := &adapterkit.OpenSpec{Spec: s.spec, Session: s.id, Fork: s.fork}
	if spec.Launch != nil {
		spec.Instructions = spec.Launch.Instructions
		spec.MCPServers = spec.Launch.MCPServers
	}
	s.connection++
	connection := s.connection
	octx, cancel := context.WithCancelCause(context.WithoutCancel(ctx))
	s.cancelOpen = cancel
	m.mu.Unlock()
	defer cancel(nil)
	var timer interface{ Stop() bool }
	if spec.Fork != nil {
		timer = m.clock.AfterFunc(forkTimeout, func() { cancel(errForkTimeout) })
	}
	spec.OnExit = func(c adapterkit.Conn) { m.connExited(s, c) }
	c, err := s.adapter.Open(octx, spec, func(ev *agentrun.Event) { m.observe(s, connection, ev) })
	if timer != nil {
		timer.Stop()
	}
	if err != nil {
		failure := classifyOpen(spec, err, context.Cause(octx))
		m.exitSession(s, failure.Reason, failure.Err)
		return nil, failure
	}
	m.mu.Lock()
	s.cancelOpen = nil
	if s.closed {
		m.mu.Unlock()
		return nil, errors.Join(agentrun.ErrUnknownSession, m.closeConn(ctx, c))
	}
	s.conn = c
	s.lastUsed = m.clock.Now()
	s.turned = false
	m.mu.Unlock()
	m.kickReaper()
	return c, nil
}

// classifyOpen gives an open failure its reason: fork failures become fork_failed or
// fork_timeout, and errors without a reason become provider failures.
func classifyOpen(spec *adapterkit.OpenSpec, err, cause error) *agentrun.FailureError {
	if spec.Fork != nil {
		reason := agentrun.FailureForkFailed
		if errors.Is(cause, errForkTimeout) {
			reason = agentrun.FailureForkTimeout
		}
		return &agentrun.FailureError{Reason: reason, Err: fmt.Errorf("fork session: %w", err)}
	}
	if failure, ok := errors.AsType[*agentrun.FailureError](err); ok {
		return failure
	}
	return &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: fmt.Errorf("open session: %w", err)}
}

// observe updates the session from an adapter event, then queues it for the sink.
func (m *Manager) observe(s *session, connection uint64, ev *agentrun.Event) {
	m.mu.Lock()
	if s.connection != connection {
		m.mu.Unlock()
		return
	}
	switch ev.Type {
	case agentrun.EventSessionUpdated:
		s.spec.NativeRef = ev.NativeRef
		s.fork = nil
	case agentrun.EventTurnCompleted:
		m.endTurnLocked(s)
	case agentrun.EventBackgroundTask:
		s.observeBackgroundTask(ev.Task)
	case agentrun.EventSessionFailed, agentrun.EventTurnStarted, agentrun.EventItemStarted, agentrun.EventItemDelta,
		agentrun.EventItemCompleted, agentrun.EventItemUpdated, agentrun.EventInteractionRequested, agentrun.EventInteractionResolved:
		// no session state to update
	}
	m.mu.Unlock()
	if ev.Type == agentrun.EventTurnCompleted {
		m.kickReaper()
	}
	s.delivery.push(ev)
}

// connExited forgets a connection whose process ended; the next Send reopens the session.
func (m *Manager) connExited(s *session, c adapterkit.Conn) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if s.conn == c {
		s.conn = nil
		clear(s.tasks)
		m.endTurnLocked(s)
	}
}

// exitSession reports a failed open or crash and ends any turn the session was running.
func (m *Manager) exitSession(s *session, reason agentrun.FailureReason, err error) {
	m.mu.Lock()
	m.endTurnLocked(s)
	m.mu.Unlock()
	s.delivery.push(&agentrun.Event{Type: agentrun.EventSessionFailed, Failure: &agentrun.FailureError{Reason: reason, Err: err}})
}

// beginTurn reserves a running-turn slot for s.
func (m *Manager) beginTurn(s *session, queued bool) (uint64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	switch {
	case s.closed:
		return 0, agentrun.ErrUnknownSession
	case m.stopped:
		return 0, fmt.Errorf("%w: daemon is stopping", agentrun.ErrUnavailable)
	case s.busy:
		return 0, fmt.Errorf("%w: the session is running a turn", agentrun.ErrBusy)
	case !queued && m.running >= m.limits.MaxRunningTurns:
		return 0, fmt.Errorf("%w: %d turns are running", agentrun.ErrTurnLimit, m.running)
	}
	s.busy = true
	s.seq++
	m.running++
	return s.seq, nil
}

// abortTurn releases the slot when Send failed before the turn started.
func (m *Manager) abortTurn(s *session, seq uint64) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if s.seq == seq {
		m.endTurnLocked(s)
	}
}

func (m *Manager) endTurnLocked(s *session) {
	if !s.busy {
		return
	}
	s.busy = false
	s.turned = true
	s.lastUsed = m.clock.Now()
	if m.running > 0 {
		m.running--
	}
}

// escalate signals the session's process group when the interrupted turn is still running
// after interruptGrace: SIGTERM first, SIGKILL adapterkit.KillGrace later.
func (m *Manager) escalate(s *session, c adapterkit.Conn, seq uint64) {
	still := func() bool {
		m.mu.Lock()
		defer m.mu.Unlock()
		return s.busy && s.seq == seq && s.conn == c
	}
	m.clock.AfterFunc(interruptGrace, func() {
		if !still() {
			return
		}
		m.terminate(s, c, syscall.SIGTERM)
		m.clock.AfterFunc(adapterkit.KillGrace, func() {
			if still() {
				m.terminate(s, c, syscall.SIGKILL)
			}
		})
	})
}

func (m *Manager) terminate(s *session, c adapterkit.Conn, sig syscall.Signal) {
	m.logger.WarnContext(s.ctx, "interrupted turn did not end; signaling provider", "session_id", s.id, "signal", sig.String())
	if err := c.Terminate(s.ctx, sig); err != nil {
		m.logger.WarnContext(s.ctx, "signal provider failed", "session_id", s.id, "error", err)
	}
}

// failSession closes a session whose sink failed (§9.3.6). It runs on the delivery goroutine,
// so the shutdown continues on its own goroutine. ctx is the session context.
func (m *Manager) failSession(ctx context.Context, s *session, cause error) {
	m.mu.Lock()
	if m.sessions[s.id] == s {
		delete(m.sessions, s.id)
	}
	m.endTurnLocked(s)
	m.mu.Unlock()
	safego.Go(func() {
		cctx, cancel := m.timeout(ctx, closeTimeout)
		defer cancel()
		if err := m.shutdown(cctx, s); err != nil {
			m.logger.WarnContext(ctx, "close failed session", "session_id", s.id, "cause", cause, "error", err)
		}
	}, func(recovered any) {
		m.logger.ErrorContext(ctx, "close failed session panicked", "session_id", s.id, "error", safego.Recovered(recovered))
	})
}

// shutdown closes the connection, delivers queued events and releases the session.
func (m *Manager) shutdown(ctx context.Context, s *session) error {
	m.mu.Lock()
	s.closed = true
	c, retiring := s.conn, s.retiring
	s.conn, s.retiring = nil, nil
	if s.cancelOpen != nil {
		s.cancelOpen(agentrun.ErrUnknownSession)
	}
	m.mu.Unlock()
	var errs []error
	if retiring != nil {
		errs = append(errs, m.closeConn(ctx, retiring))
	}
	if c != nil {
		errs = append(errs, m.closeConn(ctx, c))
	}
	s.delivery.close()
	errs = append(errs, s.delivery.wait(ctx))
	s.cancel()
	return errors.Join(errs...)
}

func (*Manager) closeConn(ctx context.Context, c adapterkit.Conn) error {
	if err := c.Close(ctx); err != nil {
		return fmt.Errorf("close agent connection: %w", err)
	}
	return nil
}

func (m *Manager) kickReaper() {
	select {
	case m.kick <- struct{}{}:
	default:
	}
}

// reapIdle closes idle connections: those idle for IdleTimeoutMinutes after a turn, and the
// least recently used beyond MaxIdleProcesses for adapters with one process per session.
func (m *Manager) reapIdle(ctx context.Context) {
	m.mu.Lock()
	now := m.clock.Now()
	limit := time.Duration(m.limits.IdleTimeoutMinutes) * time.Minute
	var reap []adapterkit.Conn
	var resident []*session
	for _, s := range m.sessions {
		if s.conn == nil || s.busy || len(s.tasks) > 0 {
			continue
		}
		if s.turned && now.Sub(s.lastUsed) >= limit {
			reap = append(reap, s.conn)
			s.conn = nil
			continue
		}
		if s.conn.OwnsProcess() {
			resident = append(resident, s)
		}
	}
	slices.SortFunc(resident, func(a, b *session) int { return a.lastUsed.Compare(b.lastUsed) })
	for len(resident) > m.limits.MaxIdleProcesses {
		reap = append(reap, resident[0].conn)
		resident[0].conn = nil
		resident = resident[1:]
	}
	m.mu.Unlock()
	for _, c := range reap {
		cctx, cancel := m.timeout(ctx, closeTimeout)
		if err := m.closeConn(cctx, c); err != nil {
			m.logger.WarnContext(ctx, "reap idle agent connection failed", "error", err)
		}
		cancel()
	}
}

// timeout derives a context canceled after d on the injected clock.
func (m *Manager) timeout(parent context.Context, d time.Duration) (context.Context, context.CancelFunc) {
	ctx, cancel := context.WithCancelCause(context.WithoutCancel(parent))
	timer := m.clock.AfterFunc(d, func() { cancel(context.DeadlineExceeded) })
	return ctx, func() { timer.Stop(); cancel(context.Canceled) }
}

func validPermission(p agentrun.PermissionMode) error {
	switch p {
	case agentrun.PermissionModeDefault, agentrun.PermissionModeAuto, agentrun.PermissionModeFullAccess:
		return nil
	default:
		return &agentrun.FailureError{Reason: agentrun.FailureInvalidPermission, Err: fmt.Errorf("%w: permission %q", agentrun.ErrInvalid, p)}
	}
}
