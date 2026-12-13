package agentrunimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// ProviderSet provides the process manager and durable session service.
var ProviderSet = wire.NewSet(NewManager, NewSessions, wire.Bind(new(Runtime), new(*Manager)), wire.Bind(new(agentrun.Service), new(*Sessions)))

// Adapters lists the strategies available in this build, keyed by kind.
type Adapters map[agentrun.Provider]adapterkit.Adapter

// Manager implements Runtime. It owns the session table, the global running-turn limit,
// idle reaping and interrupt escalation; adapters own the provider protocols.
type Manager struct {
	clock    clock.Clock
	ids      idgen.Generator
	logger   *slog.Logger
	limits   config.Agents
	adapters Adapters
	cache    *runtimeCache

	kick chan struct{} // asks Running to enforce the idle limit now

	mu       sync.Mutex
	sessions map[string]*session
	running  int // turns in progress across all sessions
	stopped  bool
}

var _ Runtime = (*Manager)(nil)

// NewManager constructs a manager. The adapters were built by the composition root.
func NewManager(cfg config.Values, adapters Adapters, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) *Manager {
	return &Manager{
		clock: clk, ids: ids, logger: logger, limits: cfg.AgentSettings(), adapters: adapters,
		cache: newRuntimeCache(clk), kick: make(chan struct{}, 1), sessions: make(map[string]*session),
	}
}

// Models implements Runtime.
func (m *Manager) Models(ctx context.Context, kind agentrun.Provider) ([]agentrun.Model, error) {
	a, err := m.adapter(kind)
	if err != nil {
		return nil, err
	}
	rt, err := m.cache.probe(ctx, kind, a)
	if err != nil {
		return nil, fmt.Errorf("probe %s: %w", kind, err)
	}
	if !rt.Available {
		return nil, fmt.Errorf("list %s models: %w: %s", kind, agentrun.ErrUnavailable, rt.Reason)
	}
	models, err := m.cache.models(ctx, kind, a, rt)
	if err != nil {
		return nil, fmt.Errorf("list %s models: %w", kind, err)
	}
	return models, nil
}

// Probe implements Runtime.
func (m *Manager) Probe(ctx context.Context, kind agentrun.Provider) (agentrun.Runtime, error) {
	a, err := m.adapter(kind)
	if err != nil {
		return agentrun.Runtime{}, err
	}
	rt, err := m.cache.probe(ctx, kind, a)
	if err != nil {
		return agentrun.Runtime{}, fmt.Errorf("probe %s: %w", kind, err)
	}
	return rt, nil
}

// Start implements Runtime.
func (m *Manager) Start(ctx context.Context, spec *agentrun.Spec, sink agentrun.Sink) (string, error) {
	return m.open(ctx, spec, nil, sink)
}

// Fork implements Runtime.
func (m *Manager) Fork(ctx context.Context, spec *agentrun.ForkSpec, sink agentrun.Sink) (string, error) {
	if spec.SourceRef == "" {
		return "", fmt.Errorf("fork %s session: %w: empty source reference", spec.Provider, agentrun.ErrInvalid)
	}
	open := spec.Spec // copied so the caller's spec is not changed
	open.NativeRef = ""
	return m.open(ctx, &open, &adapterkit.ForkSource{Ref: spec.SourceRef, TurnRef: spec.SourceTurnRef}, sink)
}

// Send implements Runtime. It reopens a reaped or exited session from its NativeRef.
func (m *Manager) Send(ctx context.Context, id string, in *agentrun.Input) error {
	s, err := m.session(id)
	if err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	if err := s.lock(ctx); err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	defer s.unlock()
	seq, err := m.beginTurn(s, in.Queued)
	if err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	err = m.sendTurn(ctx, s, in)
	if err != nil {
		m.abortTurn(s, seq)
		return fmt.Errorf("send to session: %w", err)
	}
	return nil
}

// Steer implements Runtime.
func (m *Manager) Steer(ctx context.Context, id string, in *agentrun.Input) error {
	c, err := m.busyConn(id)
	if err != nil {
		return fmt.Errorf("steer session: %w", err)
	}
	if err := c.Steer(ctx, in); err != nil {
		return fmt.Errorf("steer session: %w", err)
	}
	return nil
}

// Respond implements Runtime.
func (m *Manager) Respond(ctx context.Context, id, interactionID string, r agentrun.Response) error {
	c, err := m.busyConn(id)
	if err != nil {
		return fmt.Errorf("respond to interaction %s: %w", interactionID, err)
	}
	if err := c.Respond(ctx, interactionID, r); err != nil {
		return fmt.Errorf("respond to interaction %s: %w", interactionID, err)
	}
	return nil
}

// SetPermissionMode implements Runtime. A reaped session applies it when it reopens.
func (m *Manager) SetPermissionMode(ctx context.Context, id string, p agentrun.PermissionMode) error {
	if err := validPermission(p); err != nil {
		return fmt.Errorf("set session permission: %w", err)
	}
	s, err := m.session(id)
	if err != nil {
		return fmt.Errorf("set session permission: %w", err)
	}
	if err := s.lock(ctx); err != nil {
		return fmt.Errorf("set session permission: %w", err)
	}
	defer s.unlock()
	m.mu.Lock()
	c := s.conn
	m.mu.Unlock()
	if c != nil {
		if err := c.SetPermissionMode(ctx, p); err != nil {
			return fmt.Errorf("set session permission: %w", err)
		}
	}
	m.mu.Lock()
	s.spec.PermissionMode = p
	m.mu.Unlock()
	return nil
}

// Interrupt implements Runtime. It reports ErrNoRunningTurn when idle; when the turn
// does not end within interruptGrace the session's process group gets SIGTERM, then SIGKILL.
func (m *Manager) Interrupt(ctx context.Context, id string) error {
	s, err := m.session(id)
	if err != nil {
		return fmt.Errorf("interrupt session: %w", err)
	}
	m.mu.Lock()
	c, busy, seq := s.conn, s.busy, s.seq
	m.mu.Unlock()
	if !busy || c == nil {
		return agentrun.ErrNoRunningTurn
	}
	if err := c.Interrupt(ctx); err != nil {
		return fmt.Errorf("interrupt session: %w", err)
	}
	m.escalate(s, c, seq)
	return nil
}

// Close implements Runtime. Queued events are delivered before it returns.
func (m *Manager) Close(ctx context.Context, id string) error {
	m.mu.Lock()
	s, ok := m.sessions[id]
	if ok {
		delete(m.sessions, id)
		m.endTurnLocked(s)
	}
	m.mu.Unlock()
	if !ok {
		return fmt.Errorf("close session: %w", agentrun.ErrUnknownSession)
	}
	return m.shutdown(ctx, s)
}

// Starting implements lifecycle.Starter.
func (*Manager) Starting(context.Context) error { return nil }

// Running implements lifecycle.Runner; it reaps idle processes until ctx ends.
func (m *Manager) Running(ctx context.Context) error {
	for {
		timer := m.clock.NewTimer(reapInterval)
		select {
		case <-timer.C():
			m.reapIdle(ctx)
		case <-m.kick:
			timer.Stop()
			m.reapIdle(ctx)
		case <-ctx.Done():
			timer.Stop()
			return nil
		}
	}
}

// Stopping implements lifecycle.Stopper. It closes every session, then the adapters' shared
// processes.
func (m *Manager) Stopping(ctx context.Context, _ error) error {
	m.mu.Lock()
	m.stopped = true
	sessions := make([]*session, 0, len(m.sessions))
	for _, s := range m.sessions {
		sessions = append(sessions, s)
	}
	clear(m.sessions)
	m.running = 0
	m.mu.Unlock()
	var errs []error
	for _, s := range sessions {
		errs = append(errs, m.shutdown(ctx, s))
	}
	kinds := make([]agentrun.Provider, 0, len(m.adapters))
	for kind := range m.adapters {
		kinds = append(kinds, kind)
	}
	slices.Sort(kinds)
	for _, kind := range kinds {
		if st, ok := m.adapters[kind].(adapterkit.Stopper); ok {
			if err := st.Stop(ctx); err != nil {
				errs = append(errs, fmt.Errorf("stop %s adapter: %w", kind, err))
			}
		}
	}
	return errors.Join(errs...)
}

func (m *Manager) sendTurn(ctx context.Context, s *session, in *agentrun.Input) error {
	if err := m.updateLaunch(ctx, s, in.Launch); err != nil {
		return err
	}
	c, err := m.ensureConn(ctx, s)
	if err != nil {
		return err
	}
	payload := *in
	payload.Launch = nil
	if err := c.Send(ctx, &payload); err != nil {
		return fmt.Errorf("deliver input: %w", err)
	}
	return nil
}

func (m *Manager) adapter(kind agentrun.Provider) (adapterkit.Adapter, error) {
	a, ok := m.adapters[kind]
	if !ok {
		return nil, fmt.Errorf("select %q adapter: %w", kind, agentrun.ErrUnavailable)
	}
	return a, nil
}

func (m *Manager) session(id string) (*session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return nil, agentrun.ErrUnknownSession
	}
	return s, nil
}

// busyConn returns the connection of a session that is running a turn.
func (m *Manager) busyConn(id string) (adapterkit.Conn, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return nil, agentrun.ErrUnknownSession
	}
	if !s.busy || s.conn == nil {
		return nil, agentrun.ErrNoRunningTurn
	}
	return s.conn, nil
}

// Timing of background work (§9.3.16).
const (
	reapInterval   = time.Minute
	interruptGrace = 10 * time.Second
	closeTimeout   = 30 * time.Second
)
