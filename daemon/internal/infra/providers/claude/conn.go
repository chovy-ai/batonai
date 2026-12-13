package claude

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strconv"
	"sync"
	"sync/atomic"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
)

// claudeConn is one resident Claude Code process. Its reader goroutine translates stream-json
// messages into events; other methods write control requests and user messages.
type claudeConn struct {
	model       string
	effort      string
	serviceTier string
	adapter     *Adapter
	child       *adapterkit.Child
	emit        adapterkit.Emit
	onExit      func(adapterkit.Conn)
	logger      *slog.Logger // carries the session ID
	redact      adapterkit.Redactor

	initResult json.RawMessage
	ref        claudeRef
	nextID     atomic.Uint64

	mu           sync.Mutex
	waiters      map[string]chan claudeControlResult
	interactions map[string]*claudeRequest // keyed by the BatonAI interaction ID
	running      bool
	opened       bool // initialize succeeded; earlier exits are reported by launch
	closing      bool
	exited       bool
	interrupted  bool
	compacting   bool
	turn         claudeTurn // owned by the reader goroutine
}

type claudeControlResult struct {
	response json.RawMessage
	err      error
}

// launch starts the process and waits for the initialize response.
func (a *Adapter) launch(ctx context.Context, spec *process.Spec, ref claudeRef, emit adapterkit.Emit, onExit func(adapterkit.Conn), session string, hooks launchHooks) (*claudeConn, error) {
	c := &claudeConn{
		adapter: a, emit: emit, onExit: onExit, ref: ref, turn: newClaudeTurn(), logger: a.logger.With("session_id", session),
		redact: hooks.redact, waiters: make(map[string]chan claudeControlResult), interactions: make(map[string]*claudeRequest),
	}
	ch, err := adapterkit.StartChild(ctx, a.procs, a.clock, spec, adapterkit.ChildHooks{
		OnLine:    c.dispatch,
		OnExit:    c.exit,
		OnPanic:   func(err error) { c.exit(adapterkit.ChildExit{ReadErr: err}) },
		OnStopped: hooks.release, Redact: hooks.redact,
	})
	if err != nil {
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	c.child = ch
	resp, err := c.control(ctx, map[string]any{"subtype": "initialize"})
	if err != nil {
		stopErr := c.Close(context.WithoutCancel(ctx))
		return nil, errors.Join(fmt.Errorf("initialize claude: %w", err), stopErr)
	}
	c.mu.Lock()
	c.initResult, c.opened = resp, true
	exited := c.exited
	c.mu.Unlock()
	if exited {
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: errors.New("claude exited after initialize")}
	}
	return c, nil
}

// Send implements adapterkit.Conn. turn.started is emitted before the input is written so it
// precedes the turn's output; a write that then fails ends the turn with turn.completed, and
// Send returns nil because the outcome was reported by events.
func (c *claudeConn) Send(ctx context.Context, in *agentrun.Input) error {
	content, err := claudeContent(in)
	if err != nil {
		return err
	}
	c.mu.Lock()
	if c.running {
		c.mu.Unlock()
		return agentrun.ErrBusy
	}
	c.mu.Unlock()
	if err := c.applySettings(ctx, in); err != nil {
		return err
	}
	c.mu.Lock()
	c.running = true
	c.compacting = in.Compact
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventTurnStarted, TurnStatus: agentrun.TurnRunning})
	if err := c.writeContent(content); err != nil {
		c.failStartedTurn(err)
	}
	return nil
}

// Steer implements adapterkit.Conn: Claude reads a user message written during a turn as added input.
func (c *claudeConn) Steer(_ context.Context, in *agentrun.Input) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !c.running {
		return agentrun.ErrNoRunningTurn
	}
	return c.writeUser(in)
}

// SetPermissionMode implements adapterkit.Conn.
func (c *claudeConn) SetPermissionMode(ctx context.Context, p agentrun.PermissionMode) error {
	if _, err := c.control(ctx, map[string]any{"subtype": "set_permission_mode", "mode": claudeMode(p)}); err != nil {
		return fmt.Errorf("set claude permission mode: %w", err)
	}
	return nil
}

// Interrupt implements adapterkit.Conn: open questions get empty answers and open approvals are denied
// before the interrupt control request.
func (c *claudeConn) Interrupt(ctx context.Context) error {
	c.mu.Lock()
	if !c.running {
		c.mu.Unlock()
		return agentrun.ErrNoRunningTurn
	}
	open := make(map[string]agentrun.InteractionStatus, len(c.interactions))
	for id, interaction := range c.interactions {
		status := agentrun.InteractionDeclined
		if interaction.question {
			status = agentrun.InteractionCancelled
		}
		open[id] = status
	}
	c.mu.Unlock()
	var errs []error
	for id, status := range open {
		errs = append(errs, c.Respond(ctx, id, agentrun.Response{Status: status, Msg: "The user interrupted the turn."}))
	}
	c.mu.Lock()
	c.interrupted = c.running
	c.mu.Unlock()
	if _, err := c.control(ctx, map[string]any{"subtype": "interrupt"}); err != nil {
		errs = append(errs, fmt.Errorf("interrupt claude turn: %w", err))
	}
	return errors.Join(errs...)
}

// Terminate implements adapterkit.Conn.
func (c *claudeConn) Terminate(ctx context.Context, sig process.Signal) error {
	if err := c.child.Signal(ctx, sig); err != nil {
		return fmt.Errorf("terminate claude: %w", err)
	}
	return nil
}

// OwnsProcess implements adapterkit.Conn.
func (*claudeConn) OwnsProcess() bool { return true }

// Close implements adapterkit.Conn. No event is emitted after it returns.
func (c *claudeConn) Close(ctx context.Context) error {
	c.mu.Lock()
	c.closing = true
	c.mu.Unlock()
	if err := c.child.Stop(ctx); err != nil {
		return fmt.Errorf("close claude: %w", err)
	}
	return nil
}

func (c *claudeConn) applySettings(ctx context.Context, in *agentrun.Input) error {
	settings := make(map[string]any)
	if in.Model != "" && c.model != in.Model {
		settings["model"] = in.Model
	}
	if in.ReasoningEffort != "" && c.effort != in.ReasoningEffort {
		if in.ReasoningEffort == "default" {
			settings["effortLevel"] = nil
		} else {
			settings["effortLevel"] = in.ReasoningEffort
		}
	}
	if in.ServiceTier != "" && c.serviceTier != in.ServiceTier {
		settings["fastMode"] = in.ServiceTier == "fast"
	}
	if len(settings) == 0 {
		return nil
	}
	if _, err := c.control(ctx, map[string]any{"subtype": "apply_flag_settings", "settings": settings}); err != nil {
		return fmt.Errorf("apply Claude turn settings: %w", err)
	}
	if in.Model != "" {
		c.model = in.Model
	}
	if in.ReasoningEffort != "" {
		c.effort = in.ReasoningEffort
	}
	if in.ServiceTier != "" {
		c.serviceTier = in.ServiceTier
	}
	return nil
}

// control sends a control request and waits for its response.
func (c *claudeConn) control(ctx context.Context, request map[string]any) (json.RawMessage, error) {
	id := "baton-" + strconv.FormatUint(c.nextID.Add(1), 10)
	wait := make(chan claudeControlResult, 1)
	c.mu.Lock()
	if c.exited {
		c.mu.Unlock()
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: errors.New("claude process exited")}
	}
	c.waiters[id] = wait
	c.mu.Unlock()
	if err := c.child.Write(map[string]any{"type": "control_request", "request_id": id, "request": request}); err != nil {
		c.dropWaiter(id)
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	select {
	case r := <-wait:
		return r.response, r.err
	case <-ctx.Done():
		c.dropWaiter(id)
		return nil, fmt.Errorf("wait for claude %v: %w", request["subtype"], ctx.Err())
	}
}

func (c *claudeConn) dropWaiter(id string) {
	c.mu.Lock()
	delete(c.waiters, id)
	c.mu.Unlock()
}

// failStartedTurn ends a started turn whose input could not be written. exit may see the same
// broken pipe; whichever clears running first emits the turn.completed.
func (c *claudeConn) failStartedTurn(err error) {
	c.mu.Lock()
	running := c.running
	c.running = false
	c.mu.Unlock()
	if !running {
		return
	}
	failure, ok := errors.AsType[*agentrun.FailureError](err)
	if !ok {
		failure = &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed, Failure: failure})
}

func (c *claudeConn) writeUser(in *agentrun.Input) error {
	content, err := claudeContent(in)
	if err != nil {
		return err
	}
	return c.writeContent(content)
}

func (c *claudeConn) writeContent(content any) error {
	if err := c.child.Write(map[string]any{
		"type": "user", "message": map[string]any{"role": "user", "content": content},
	}); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	return nil
}

// exit runs once after the process ended and its output was read.
func (c *claudeConn) exit(e adapterkit.ChildExit) {
	c.mu.Lock()
	if c.exited {
		c.mu.Unlock()
		return
	}
	c.exited = true
	report, running := c.opened && !c.closing, c.running
	c.running = false
	for id, wait := range c.waiters {
		wait <- claudeControlResult{err: &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: e.Err()}}
		delete(c.waiters, id)
	}
	c.mu.Unlock()
	if !report || c.onExit == nil {
		return
	}
	c.onExit(c)
	reason := agentrun.FailureTransport
	if c.ref.ForkFrom != "" {
		reason = agentrun.FailureForkFailed // the fork happens with the first turn
	}
	failure := &agentrun.FailureError{Reason: reason, Err: fmt.Errorf("claude exited: %w", e.Err())}
	if running {
		c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed, Failure: failure})
	}
	c.emit(&agentrun.Event{Type: agentrun.EventSessionFailed, Failure: failure})
}
