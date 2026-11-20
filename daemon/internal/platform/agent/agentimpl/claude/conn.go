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

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

// claudeConn is one resident Claude Code process. Its reader goroutine translates stream-json
// messages into events; other methods write control requests and user messages.
type claudeConn struct {
	adapter *Adapter
	child   *adapter.Child
	emit    adapter.Emit
	onExit  func(adapter.Conn)
	logger  *slog.Logger // carries the session ID

	initResult json.RawMessage
	ref        claudeRef
	nextID     atomic.Uint64

	mu          sync.Mutex
	waiters     map[string]chan claudeControlResult
	requests    map[string]*claudeRequest // open can_use_tool requests by request_id
	running     bool
	opened      bool // initialize succeeded; earlier exits are reported by launch
	closing     bool
	exited      bool
	interrupted bool
	turn        claudeTurn // owned by the reader goroutine
}

type claudeControlResult struct {
	response json.RawMessage
	err      error
}

// launch starts the process and waits for the initialize response.
func (a *Adapter) launch(ctx context.Context, path, dir string, args []string, ref claudeRef, emit adapter.Emit, onExit func(adapter.Conn), session string) (*claudeConn, error) {
	c := &claudeConn{
		adapter: a, emit: emit, onExit: onExit, ref: ref, turn: newClaudeTurn(), logger: a.logger.With("session", session),
		waiters: make(map[string]chan claudeControlResult), requests: make(map[string]*claudeRequest),
	}
	spec := &process.Spec{Path: path, Args: args, Dir: dir, Env: claudeEnv(path)}
	ch, err := adapter.StartChild(ctx, a.procs, a.clock, spec, adapter.ChildHooks{
		OnLine:  c.dispatch,
		OnExit:  c.exit,
		OnPanic: func(err error) { c.exit(adapter.ChildExit{ReadErr: err}) },
	})
	if err != nil {
		return nil, &agent.FailureError{Reason: agent.FailureTransport, Err: err}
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
		return nil, &agent.FailureError{Reason: agent.FailureTransport, Err: errors.New("claude exited after initialize")}
	}
	return c, nil
}

// Send implements adapter.Conn.
func (c *claudeConn) Send(ctx context.Context, in agent.Input) error {
	c.mu.Lock()
	if c.running {
		c.mu.Unlock()
		return agent.ErrBusy
	}
	c.running = true
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventTurnStarted})
	if err := c.writeUser(ctx, in); err != nil {
		c.mu.Lock()
		c.running = false
		c.mu.Unlock()
		return err
	}
	return nil
}

// Steer implements adapter.Conn: Claude reads a user message written during a turn as added input.
func (c *claudeConn) Steer(ctx context.Context, in agent.Input) error {
	c.mu.Lock()
	running := c.running
	c.mu.Unlock()
	if !running {
		return fmt.Errorf("%w: no running turn to steer", agent.ErrInvalid)
	}
	return c.writeUser(ctx, in)
}

// SetPermission implements adapter.Conn.
func (c *claudeConn) SetPermission(ctx context.Context, p agent.Permission) error {
	if _, err := c.control(ctx, map[string]any{"subtype": "set_permission_mode", "mode": claudeMode(p)}); err != nil {
		return fmt.Errorf("set claude permission mode: %w", err)
	}
	return nil
}

// Interrupt implements adapter.Conn: open questions get empty answers and open approvals are denied
// before the interrupt control request.
func (c *claudeConn) Interrupt(ctx context.Context) error {
	c.mu.Lock()
	open := make([]*claudeRequest, 0, len(c.requests))
	for _, r := range c.requests {
		open = append(open, r)
	}
	c.mu.Unlock()
	var errs []error
	for _, r := range open {
		errs = append(errs, c.Respond(ctx, r.id, agent.Response{
			Allow: r.question, Answers: map[string][]string{}, Message: "The user interrupted the turn.",
		}))
	}
	c.mu.Lock()
	c.interrupted = c.running
	c.mu.Unlock()
	if _, err := c.control(ctx, map[string]any{"subtype": "interrupt"}); err != nil {
		errs = append(errs, fmt.Errorf("interrupt claude turn: %w", err))
	}
	return errors.Join(errs...)
}

// Terminate implements adapter.Conn.
func (c *claudeConn) Terminate(ctx context.Context, sig process.Signal) error {
	if err := c.child.Signal(ctx, sig); err != nil {
		return fmt.Errorf("terminate claude: %w", err)
	}
	return nil
}

// Close implements adapter.Conn. No event is emitted after it returns.
func (c *claudeConn) Close(ctx context.Context) error {
	c.mu.Lock()
	c.closing = true
	c.mu.Unlock()
	if err := c.child.Stop(ctx); err != nil {
		return fmt.Errorf("close claude: %w", err)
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
		return nil, &agent.FailureError{Reason: agent.FailureTransport, Err: errors.New("claude process exited")}
	}
	c.waiters[id] = wait
	c.mu.Unlock()
	if err := c.child.Write(map[string]any{"type": "control_request", "request_id": id, "request": request}); err != nil {
		c.dropWaiter(id)
		return nil, &agent.FailureError{Reason: agent.FailureTransport, Err: err}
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

func (c *claudeConn) writeUser(_ context.Context, in agent.Input) error {
	content, err := claudeContent(in)
	if err != nil {
		return err
	}
	key, err := c.adapter.ids.New()
	if err != nil {
		return fmt.Errorf("generate input item key: %w", err)
	}
	if err := c.child.Write(map[string]any{
		"type": "user", "message": map[string]any{"role": "user", "content": content},
	}); err != nil {
		return &agent.FailureError{Reason: agent.FailureTransport, Err: err}
	}
	c.emit(&agent.Event{Type: agent.EventItemCompleted, Item: &agent.Item{
		Key: "user:" + key.String(), Kind: agent.ItemUserInput, Status: agent.ItemCompleted, Text: in.Text,
	}})
	return nil
}

// exit runs once after the process ended and its output was read.
func (c *claudeConn) exit(e adapter.ChildExit) {
	c.mu.Lock()
	if c.exited {
		c.mu.Unlock()
		return
	}
	c.exited = true
	report, running := c.opened && !c.closing, c.running
	c.running = false
	for id, wait := range c.waiters {
		wait <- claudeControlResult{err: &agent.FailureError{Reason: agent.FailureTransport, Err: e.Err()}}
		delete(c.waiters, id)
	}
	c.mu.Unlock()
	if !report || c.onExit == nil {
		return
	}
	c.onExit(c)
	reason := agent.FailureTransport
	if c.ref.ForkFrom != "" {
		reason = agent.FailureForkFailed // the fork happens with the first turn
	}
	failure := &agent.FailureError{Reason: reason, Err: fmt.Errorf("claude exited: %w", e.Err())}
	if running {
		c.emit(&agent.Event{Type: agent.EventTurnEnded, TurnStatus: agent.TurnFailed, Failure: failure})
	}
	c.emit(&agent.Event{Type: agent.EventSessionExited, Failure: failure})
}
