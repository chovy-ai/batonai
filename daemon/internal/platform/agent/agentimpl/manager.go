package agentimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/adapter"
)

// ProviderSet provides the manager as agent.Manager.
var ProviderSet = wire.NewSet(NewManager, wire.Bind(new(agent.Manager), new(*Manager)))

// Adapters lists the strategies available in this build, keyed by kind.
type Adapters map[agent.Provider]adapter.Adapter

// Manager implements agent.Manager. It owns the session table, the global running-turn limit,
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

var _ agent.Manager = (*Manager)(nil)

// NewManager constructs a manager. The adapters were built by the composition root.
func NewManager(cfg config.Values, adapters Adapters, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) *Manager {
	return &Manager{
		clock: clk, ids: ids, logger: logger, limits: cfg.AgentSettings(), adapters: adapters,
		cache: newRuntimeCache(clk), kick: make(chan struct{}, 1), sessions: make(map[string]*session),
	}
}

// Models implements agent.Manager.
func (m *Manager) Models(ctx context.Context, kind agent.Provider) ([]agent.Model, error) {
	a, err := m.adapter(kind)
	if err != nil {
		return nil, err
	}
	rt, err := m.cache.probe(ctx, kind, a)
	if err != nil {
		return nil, fmt.Errorf("probe %s: %w", kind, err)
	}
	if !rt.Available {
		return nil, fmt.Errorf("list %s models: %w: %s", kind, agent.ErrUnavailable, rt.Reason)
	}
	models, err := m.cache.models(ctx, kind, a, rt)
	if err != nil {
		return nil, fmt.Errorf("list %s models: %w", kind, err)
	}
	return models, nil
}

// Probe implements agent.Manager.
func (m *Manager) Probe(ctx context.Context, kind agent.Provider) (agent.Runtime, error) {
	a, err := m.adapter(kind)
	if err != nil {
		return agent.Runtime{}, err
	}
	rt, err := m.cache.probe(ctx, kind, a)
	if err != nil {
		return agent.Runtime{}, fmt.Errorf("probe %s: %w", kind, err)
	}
	return rt, nil
}

// Start implements agent.Manager.
func (m *Manager) Start(ctx context.Context, spec *agent.Spec, sink agent.Sink) (string, error) {
	return m.open(ctx, spec, nil, sink)
}

// Fork implements agent.Manager.
func (m *Manager) Fork(ctx context.Context, spec *agent.ForkSpec, sink agent.Sink) (string, error) {
	if spec.SourceRef == "" {
		return "", fmt.Errorf("fork %s session: %w: empty source reference", spec.Provider, agent.ErrInvalid)
	}
	open := spec.Spec // copied so the caller's spec is not changed
	open.NativeRef = ""
	return m.open(ctx, &open, &adapter.ForkSource{Ref: spec.SourceRef, TurnRef: spec.SourceTurnRef}, sink)
}

// Send implements agent.Manager. It reopens a reaped or exited session from its NativeRef.
func (m *Manager) Send(ctx context.Context, id string, in agent.Input) error {
	s, err := m.session(id)
	if err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	if err := s.lock(ctx); err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	defer s.unlock()
	seq, err := m.beginTurn(s)
	if err != nil {
		return fmt.Errorf("send to session: %w", err)
	}
	c, err := m.ensureConn(ctx, s)
	if err == nil {
		err = c.Send(ctx, in)
	}
	if err != nil {
		m.abortTurn(s, seq)
		return fmt.Errorf("send to session: %w", err)
	}
	return nil
}

// Steer implements agent.Manager.
func (m *Manager) Steer(ctx context.Context, id string, in agent.Input) error {
	c, err := m.busyConn(id)
	if err != nil {
		return fmt.Errorf("steer session: %w", err)
	}
	if err := c.Steer(ctx, in); err != nil {
		return fmt.Errorf("steer session: %w", err)
	}
	return nil
}

// Respond implements agent.Manager.
func (m *Manager) Respond(ctx context.Context, id, interactionID string, r agent.Response) error {
	c, err := m.busyConn(id)
	if err != nil {
		return fmt.Errorf("respond to interaction %s: %w", interactionID, err)
	}
	if err := c.Respond(ctx, interactionID, r); err != nil {
		return fmt.Errorf("respond to interaction %s: %w", interactionID, err)
	}
	return nil
}

// SetPermissionMode implements agent.Manager. A reaped session applies it when it reopens.
func (m *Manager) SetPermissionMode(ctx context.Context, id string, p agent.PermissionMode) error {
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

// Interrupt implements agent.Manager. It returns nil when no turn is running; when the turn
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
		return nil
	}
	if err := c.Interrupt(ctx); err != nil {
		return fmt.Errorf("interrupt session: %w", err)
	}
	m.escalate(s, c, seq)
	return nil
}

// Close implements agent.Manager. Queued events are delivered before it returns.
func (m *Manager) Close(ctx context.Context, id string) error {
	m.mu.Lock()
	s, ok := m.sessions[id]
	if ok {
		delete(m.sessions, id)
		m.endTurnLocked(s)
	}
	m.mu.Unlock()
	if !ok {
		return fmt.Errorf("close session: %w", agent.ErrUnknownSession)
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
	kinds := make([]agent.Provider, 0, len(m.adapters))
	for kind := range m.adapters {
		kinds = append(kinds, kind)
	}
	slices.Sort(kinds)
	for _, kind := range kinds {
		if st, ok := m.adapters[kind].(adapter.Stopper); ok {
			if err := st.Stop(ctx); err != nil {
				errs = append(errs, fmt.Errorf("stop %s adapter: %w", kind, err))
			}
		}
	}
	return errors.Join(errs...)
}

func (m *Manager) adapter(kind agent.Provider) (adapter.Adapter, error) {
	a, ok := m.adapters[kind]
	if !ok {
		return nil, fmt.Errorf("select %q adapter: %w", kind, agent.ErrUnavailable)
	}
	return a, nil
}

func (m *Manager) session(id string) (*session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return nil, agent.ErrUnknownSession
	}
	return s, nil
}

// busyConn returns the connection of a session that is running a turn.
func (m *Manager) busyConn(id string) (adapter.Conn, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[id]
	if !ok {
		return nil, agent.ErrUnknownSession
	}
	if !s.busy || s.conn == nil {
		return nil, fmt.Errorf("%w: no running turn", agent.ErrInvalid)
	}
	return s.conn, nil
}

// Timing of background work (§9.3.16).
const (
	reapInterval   = time.Minute
	interruptGrace = 10 * time.Second
	closeTimeout   = 30 * time.Second
)
