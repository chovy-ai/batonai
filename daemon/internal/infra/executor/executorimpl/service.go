// Package executorimpl implements the stateless cloud executor over infra/agentrun.
package executorimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/executor"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providerauth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Options tunes buffer sizes and deduplication cache limits.
type Options struct {
	MaxBufferBytes int
	MaxBatchEvents int
	MaxBatchBytes  int
	CommandCache   int
}

// Service implements executor.Service with pure in-memory runtime state.
type Service struct {
	agents   agentrun.Service
	auth     providerauth.Service
	logger   *slog.Logger
	instance executor.Instance
	buf      *eventBuffer
	cacheCap int

	mu       sync.Mutex
	sessions map[string]*nativeSession
}

type nativeSession struct {
	nativeID       string
	conversationID string
	handle         string

	mu            sync.Mutex
	currentTurnID string
	running       bool
	activeTasks   map[string]struct{}

	sends      *idCache[string]
	steers     *idCache[struct{}]
	responds   *idCache[struct{}]
	interrupts *idCache[struct{}]
}

type idCache[V any] struct {
	cap   int
	order []string
	items map[string]V
}

func newIDCache[V any](capacity int) *idCache[V] {
	if capacity <= 0 {
		capacity = executor.DefaultCommandCache
	}
	return &idCache[V]{cap: capacity, items: make(map[string]V, capacity)}
}

func (c *idCache[V]) get(key string) (V, bool) {
	v, ok := c.items[key]
	return v, ok
}

func (c *idCache[V]) put(key string, val V) {
	if _, exists := c.items[key]; exists {
		c.items[key] = val
		return
	}
	c.items[key] = val
	c.order = append(c.order, key)
	for len(c.order) > c.cap {
		oldest := c.order[0]
		c.order = c.order[1:]
		delete(c.items, oldest)
	}
}

var _ executor.Service = (*Service)(nil)

// New creates a stateless executor Service with a fresh random instance_id and started_at (C19).
func New(agents agentrun.Service, auth providerauth.Service, clk clock.Clock, ids idgen.Generator, logger *slog.Logger, opts Options) (*Service, error) {
	rawID, err := ids.New()
	if err != nil {
		return nil, fmt.Errorf("generate executor instance id: %w", err)
	}
	inst := executor.Instance{
		ID:        rawID.String(),
		StartedAt: clk.Now().UTC(),
	}
	cacheCap := opts.CommandCache
	if cacheCap <= 0 {
		cacheCap = executor.DefaultCommandCache
	}
	return &Service{
		agents:   agents,
		auth:     auth,
		logger:   logger.With("module", "executor", "instance_id", inst.ID),
		instance: inst,
		buf:      newEventBuffer(inst.ID, opts.MaxBufferBytes, opts.MaxBatchEvents, opts.MaxBatchBytes),
		cacheCap: cacheCap,
		sessions: make(map[string]*nativeSession),
	}, nil
}

// Instance returns this executor process's unique instance identity.
func (s *Service) Instance() executor.Instance {
	return s.instance
}

// Open opens a native provider session idempotently by nativeSessionID (C13, C17).
func (s *Service) Open(ctx context.Context, nativeSessionID, conversationID string, spec *agentrun.Spec) (executor.OpenResult, error) {
	if nativeSessionID == "" || conversationID == "" || spec == nil {
		return executor.OpenResult{}, fmt.Errorf("open native session: %w", executor.ErrInvalidRequest.With("op", "open"))
	}

	s.mu.Lock()
	if _, exists := s.sessions[nativeSessionID]; exists {
		s.mu.Unlock()
		return executor.OpenResult{Instance: s.instance, AlreadyOpen: true}, nil
	}
	s.mu.Unlock()

	ns := &nativeSession{
		nativeID:       nativeSessionID,
		conversationID: conversationID,
		activeTasks:    make(map[string]struct{}),
		sends:          newIDCache[string](s.cacheCap),
		steers:         newIDCache[struct{}](s.cacheCap),
		responds:       newIDCache[struct{}](s.cacheCap),
		interrupts:     newIDCache[struct{}](s.cacheCap),
	}

	sink := agentrun.SinkFunc(func(_ context.Context, ev *agentrun.Event) error {
		s.handleProviderEvent(ns, ev)
		return nil
	})
	handle, err := s.agents.Start(ctx, spec, sink)
	if err != nil {
		return executor.OpenResult{}, fmt.Errorf("start provider session: %w", err)
	}
	ns.handle = handle

	s.mu.Lock()
	if _, exists := s.sessions[nativeSessionID]; exists {
		s.mu.Unlock()
		if closeErr := s.agents.Close(context.WithoutCancel(ctx), handle); closeErr != nil {
			s.logger.Warn("close duplicate provider session failed", "native_session_id", nativeSessionID, "error", closeErr)
		}
		return executor.OpenResult{Instance: s.instance, AlreadyOpen: true}, nil
	}
	s.sessions[nativeSessionID] = ns
	s.mu.Unlock()

	return executor.OpenResult{Instance: s.instance, AlreadyOpen: false}, nil
}

// Send dispatches a turn idempotently by turnID and sets Queued=true (C13, C14).
func (s *Service) Send(ctx context.Context, nativeSessionID, turnID string, input *agentrun.Input) (executor.SendResult, error) {
	if nativeSessionID == "" || turnID == "" || input == nil {
		return executor.SendResult{}, fmt.Errorf("send turn: %w", executor.ErrInvalidRequest.With("op", "send"))
	}
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.SendResult{}, fmt.Errorf("send turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}

	ns.mu.Lock()
	if status, seen := ns.sends.get(turnID); seen {
		ns.mu.Unlock()
		return executor.SendResult{Instance: s.instance, Status: status, Deduplicated: true}, nil
	}
	ns.currentTurnID = turnID
	ns.running = true
	ns.sends.put(turnID, string(agentrun.TurnRunning))
	ns.mu.Unlock()

	in := *input
	in.Queued = true
	if err := s.agents.Send(ctx, ns.handle, &in); err != nil {
		ns.mu.Lock()
		if ns.currentTurnID == turnID {
			ns.running = false
			ns.currentTurnID = ""
		}
		ns.sends.put(turnID, string(agentrun.TurnFailed))
		ns.mu.Unlock()
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.SendResult{}, fmt.Errorf("send turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		return executor.SendResult{}, fmt.Errorf("send provider turn: %w", err)
	}
	return executor.SendResult{Instance: s.instance, Status: string(agentrun.TurnRunning), Deduplicated: false}, nil
}

// Steer sends mid-turn guidance idempotently by messageID (C13).
func (s *Service) Steer(ctx context.Context, nativeSessionID, messageID string, input *agentrun.Input) (executor.CommandResult, error) {
	if nativeSessionID == "" || messageID == "" || input == nil {
		return executor.CommandResult{}, fmt.Errorf("steer turn: %w", executor.ErrInvalidRequest.With("op", "steer"))
	}
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.CommandResult{}, fmt.Errorf("steer turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}
	ns.mu.Lock()
	if _, seen := ns.steers.get(messageID); seen {
		ns.mu.Unlock()
		return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
	}
	ns.mu.Unlock()

	if err := s.agents.Steer(ctx, ns.handle, input); err != nil {
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.CommandResult{}, fmt.Errorf("steer turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		return executor.CommandResult{}, fmt.Errorf("steer provider turn: %w", err)
	}

	ns.mu.Lock()
	ns.steers.put(messageID, struct{}{})
	ns.mu.Unlock()
	return executor.CommandResult{Instance: s.instance}, nil
}

// Respond replies to an approval or question interaction idempotently by interactionID (C13).
func (s *Service) Respond(ctx context.Context, nativeSessionID, interactionID string, resp agentrun.Response) (executor.CommandResult, error) {
	if nativeSessionID == "" || interactionID == "" {
		return executor.CommandResult{}, fmt.Errorf("respond interaction: %w", executor.ErrInvalidRequest.With("op", "respond"))
	}
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.CommandResult{}, fmt.Errorf("respond interaction: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}
	ns.mu.Lock()
	if _, seen := ns.responds.get(interactionID); seen {
		ns.mu.Unlock()
		return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
	}
	ns.mu.Unlock()

	if err := s.agents.Respond(ctx, ns.handle, interactionID, resp); err != nil {
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.CommandResult{}, fmt.Errorf("respond interaction: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		if errors.Is(err, agentrun.ErrInteractionClosed) {
			ns.mu.Lock()
			ns.responds.put(interactionID, struct{}{})
			ns.mu.Unlock()
			return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
		}
		return executor.CommandResult{}, fmt.Errorf("respond provider interaction: %w", err)
	}

	ns.mu.Lock()
	ns.responds.put(interactionID, struct{}{})
	ns.mu.Unlock()
	return executor.CommandResult{Instance: s.instance}, nil
}

// SetPermissionMode updates the runtime permission level of an open native session.
func (s *Service) SetPermissionMode(ctx context.Context, nativeSessionID string, mode agentrun.PermissionMode) (executor.Instance, error) {
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.Instance{}, fmt.Errorf("set permission mode: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}
	if err := s.agents.SetPermissionMode(ctx, ns.handle, mode); err != nil {
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.Instance{}, fmt.Errorf("set permission mode: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		return executor.Instance{}, fmt.Errorf("set provider permission mode: %w", err)
	}
	return s.instance, nil
}

// Interrupt interrupts an active turn idempotently by turnID (C13).
func (s *Service) Interrupt(ctx context.Context, nativeSessionID, turnID string) (executor.CommandResult, error) {
	if nativeSessionID == "" || turnID == "" {
		return executor.CommandResult{}, fmt.Errorf("interrupt turn: %w", executor.ErrInvalidRequest.With("op", "interrupt"))
	}
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.CommandResult{}, fmt.Errorf("interrupt turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}
	ns.mu.Lock()
	if _, seen := ns.interrupts.get(turnID); seen {
		ns.mu.Unlock()
		return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
	}
	if status, known := ns.sends.get(turnID); known && status != string(agentrun.TurnRunning) {
		ns.interrupts.put(turnID, struct{}{})
		ns.mu.Unlock()
		return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
	}
	ns.mu.Unlock()

	if err := s.agents.Interrupt(ctx, ns.handle); err != nil {
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.CommandResult{}, fmt.Errorf("interrupt turn: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		if errors.Is(err, agentrun.ErrNoRunningTurn) {
			ns.mu.Lock()
			ns.interrupts.put(turnID, struct{}{})
			ns.mu.Unlock()
			return executor.CommandResult{Instance: s.instance, Deduplicated: true}, nil
		}
		return executor.CommandResult{}, fmt.Errorf("interrupt provider turn: %w", err)
	}

	ns.mu.Lock()
	ns.interrupts.put(turnID, struct{}{})
	ns.mu.Unlock()
	return executor.CommandResult{Instance: s.instance}, nil
}

// StopBackgroundTasks requests cancellation of running provider background tasks.
func (s *Service) StopBackgroundTasks(ctx context.Context, nativeSessionID string, taskRefs []string) (executor.Instance, error) {
	ns, ok := s.getSession(nativeSessionID)
	if !ok {
		return executor.Instance{}, fmt.Errorf("stop background tasks: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
	}
	if err := s.agents.StopBackgroundTasks(ctx, ns.handle, taskRefs); err != nil {
		if errors.Is(err, agentrun.ErrUnknownSession) {
			s.forgetSession(nativeSessionID)
			return executor.Instance{}, fmt.Errorf("stop background tasks: %w", executor.ErrUnknownNativeSession.With("native_session_id", nativeSessionID))
		}
		return executor.Instance{}, fmt.Errorf("stop provider background tasks: %w", err)
	}
	return s.instance, nil
}

// Close closes an open native session idempotently.
func (s *Service) Close(ctx context.Context, nativeSessionID string) (executor.Instance, error) {
	if nativeSessionID == "" {
		return s.instance, nil
	}
	ns := s.forgetSession(nativeSessionID)
	if ns == nil {
		return s.instance, nil
	}
	if err := s.agents.Close(ctx, ns.handle); err != nil && !errors.Is(err, agentrun.ErrUnknownSession) {
		return s.instance, fmt.Errorf("close provider session: %w", err)
	}
	return s.instance, nil
}

// ListModels returns available models for a provider.
func (s *Service) ListModels(ctx context.Context, provider agentrun.Provider) (executor.Instance, []agentrun.Model, error) {
	models, err := s.agents.Models(ctx, provider)
	if err != nil {
		return s.instance, nil, fmt.Errorf("list provider models: %w", err)
	}
	return s.instance, models, nil
}

// Probe inspects provider CLI availability on this sandbox.
func (s *Service) Probe(ctx context.Context, provider agentrun.Provider) (executor.Instance, agentrun.Runtime, error) {
	rt, err := s.agents.Probe(ctx, provider)
	if err != nil {
		return s.instance, agentrun.Runtime{}, fmt.Errorf("probe provider: %w", err)
	}
	return s.instance, rt, nil
}

// ListRuntimeSkills lists skills installed in the provider runtime.
func (s *Service) ListRuntimeSkills(ctx context.Context, provider agentrun.Provider) (executor.Instance, []agentrun.RuntimeSkill, error) {
	skills, err := s.agents.RuntimeSkills(ctx, provider)
	if err != nil {
		return s.instance, nil, fmt.Errorf("list runtime skills: %w", err)
	}
	return s.instance, skills, nil
}

// ListRuntimeMCPServers lists MCP servers configured in the provider runtime.
func (s *Service) ListRuntimeMCPServers(ctx context.Context, provider agentrun.Provider) (executor.Instance, []agentrun.RuntimeMCPServer, error) {
	servers, err := s.agents.RuntimeMCPServers(ctx, provider)
	if err != nil {
		return s.instance, nil, fmt.Errorf("list runtime mcp servers: %w", err)
	}
	return s.instance, servers, nil
}

// ReadUsage returns provider account/session usage as JSON.
func (s *Service) ReadUsage(ctx context.Context, provider agentrun.Provider, scope agentrun.UsageScope, force bool) (executor.UsageSnapshot, error) {
	usage, err := s.agents.ReadUsage(ctx, provider, scope, force)
	if err != nil {
		return executor.UsageSnapshot{}, fmt.Errorf("read provider usage: %w", err)
	}
	raw, err := json.Marshal(usage)
	if err != nil {
		return executor.UsageSnapshot{}, fmt.Errorf("marshal usage: %w", err)
	}
	return executor.UsageSnapshot{Instance: s.instance, UsageJSON: raw}, nil
}

// GenerateTitle asks a provider to synthesize a short conversation title.
func (s *Service) GenerateTitle(ctx context.Context, provider agentrun.Provider, model, text string) (executor.Instance, string, error) {
	title, err := s.agents.GenerateTitle(ctx, provider, model, text)
	if err != nil {
		return s.instance, "", fmt.Errorf("generate title: %w", err)
	}
	return s.instance, title, nil
}

// GetStatus returns local work counts and unacknowledged event floors for sandbox idle tracking (§5.4).
func (s *Service) GetStatus(_ context.Context) executor.StatusSnapshot {
	s.mu.Lock()
	var runningTurns int32
	var activeTasks int32
	for _, ns := range s.sessions {
		ns.mu.Lock()
		if ns.running {
			runningTurns++
		}
		activeTasks += clampInt32(len(ns.activeTasks))
		ns.mu.Unlock()
	}
	s.mu.Unlock()

	var activeLogins int32
	if s.auth != nil {
		activeLogins = clampInt32(s.auth.ActiveLoginCount())
	}
	unacked, floors := s.buf.Snapshot()
	return executor.StatusSnapshot{
		Instance:              s.instance,
		RunningTurns:          runningTurns,
		ActiveBackgroundTasks: activeTasks,
		ActiveLogins:          activeLogins,
		UnackedEvents:         unacked,
		HeldSessions:          floors,
	}
}

// NextBatch blocks until numbered events are ready to stream to the sandbox runtime.
func (s *Service) NextBatch(ctx context.Context) (executor.EventBatch, error) {
	return s.buf.NextBatch(ctx)
}

// AckEvents forwards server Resume/Ack frames into the in-memory event buffer.
func (s *Service) AckEvents(isResume bool, cursors []executor.SessionCursor) executor.Instance {
	s.buf.Ack(isResume, cursors)
	return s.instance
}

func (s *Service) handleProviderEvent(ns *nativeSession, ev *agentrun.Event) {
	if ev == nil || (ev.Item != nil && ev.Item.Kind == agentrun.ItemImage) {
		return
	}

	turnID := s.updateSessionState(ns, ev)
	if ev.Type == agentrun.EventSessionFailed {
		s.forgetSession(ns.nativeID)
	}

	payload := executor.EventPayload{
		NativeRef:   ev.NativeRef,
		TurnRef:     ev.TurnRef,
		Item:        ev.Item,
		Task:        ev.Task,
		Delta:       ev.Delta,
		Interaction: ev.Interaction,
		TurnStatus:  ev.TurnStatus,
		Usage:       ev.Usage,
	}
	if ev.Failure != nil {
		coded := agentrun.FailureCode(ev.Failure)
		payload.Failure = &executor.FailurePayload{
			Code:   coded.Code(),
			Reason: string(ev.Failure.Reason),
			Msg:    ev.Failure.Error(),
		}
	}
	rawJSON, err := json.Marshal(payload)
	if err != nil {
		s.logger.Error("marshal execution event failed", "type", ev.Type, "error", err)
		return
	}
	s.buf.Push(ns.conversationID, executor.ExecutionEvent{
		NativeSessionID: ns.nativeID,
		TurnID:          turnID,
		Type:            string(ev.Type),
		PayloadJSON:     string(rawJSON),
	}, ev)
}

func (s *Service) updateSessionState(ns *nativeSession, ev *agentrun.Event) string {
	ns.mu.Lock()
	defer ns.mu.Unlock()
	turnID := ns.currentTurnID
	switch ev.Type {
	case agentrun.EventTurnCompleted:
		ns.running = false
		if turnID != "" {
			status := ev.TurnStatus
			if status == "" {
				status = agentrun.TurnCompleted
			}
			ns.sends.put(turnID, string(status))
		}
		clear(ns.activeTasks)
		ns.currentTurnID = ""
	case agentrun.EventSessionFailed:
		ns.running = false
		if turnID != "" {
			ns.sends.put(turnID, string(agentrun.TurnFailed))
		}
		clear(ns.activeTasks)
		ns.currentTurnID = ""
	case agentrun.EventBackgroundTask:
		if ev.Task != nil && ev.Task.NativeID != "" {
			if ev.Task.Status == agentrun.ItemInProgress || ev.Task.Started {
				ns.activeTasks[ev.Task.NativeID] = struct{}{}
			} else {
				delete(ns.activeTasks, ev.Task.NativeID)
			}
		}
	case agentrun.EventSessionUpdated, agentrun.EventTurnStarted, agentrun.EventItemStarted,
		agentrun.EventItemUpdated, agentrun.EventItemDelta, agentrun.EventItemCompleted,
		agentrun.EventInteractionRequested, agentrun.EventInteractionResolved:
	}
	return turnID
}

func (s *Service) getSession(nativeSessionID string) (*nativeSession, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	ns, ok := s.sessions[nativeSessionID]
	return ns, ok
}

func (s *Service) forgetSession(nativeSessionID string) *nativeSession {
	s.mu.Lock()
	defer s.mu.Unlock()
	ns := s.sessions[nativeSessionID]
	delete(s.sessions, nativeSessionID)
	return ns
}

func clampInt32(v int) int32 {
	if v <= 0 {
		return 0
	}
	if v > 1<<30 {
		return 1 << 30
	}
	return int32(v)
}
