//go:build dev

package scripted

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

// conn plays the scenario's turns in order, one per Send, on a safego goroutine.
type conn struct {
	adapter   *Adapter
	emit      adapter.Emit
	onExit    func(adapter.Conn)
	closed    chan struct{} // closed once by Close or Terminate
	closeOnce sync.Once

	mu        sync.Mutex
	next      int                            // index of the next scenario turn
	stop      chan struct{}                  // closed by Interrupt; nil while idle
	done      chan struct{}                  // closed when the running turn's goroutine ends
	responses map[string]chan agent.Response // request ID to its answer, created by either side
	kinds     map[string]agent.ItemKind      // item key to kind, so item.completed may omit it
	exited    bool
}

var _ adapter.Conn = (*conn)(nil)

// newConn returns an open connection; it lives until Close or Terminate, not the Open call.
func newConn(a *Adapter, spec *adapter.OpenSpec, emit adapter.Emit) *conn {
	return &conn{
		adapter: a, emit: emit, onExit: spec.OnExit, closed: make(chan struct{}),
		responses: make(map[string]chan agent.Response), kinds: make(map[string]agent.ItemKind),
	}
}

// Send takes the next scenario turn. A turn whose match does not fit the input, or no turn
// left, is a protocol failure rather than a silent skip.
func (c *conn) Send(ctx context.Context, in agent.Input) error {
	if err := c.settle(ctx); err != nil {
		return err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	switch {
	case c.exited:
		return &agent.FailureError{Reason: agent.FailureTransport, Err: errors.New("scripted session exited")}
	case c.stop != nil:
		return agent.ErrBusy
	case c.next >= len(c.adapter.scenario.Turns):
		return &agent.FailureError{Reason: agent.FailureProtocol, Err: fmt.Errorf("no scripted turn %d", c.next)}
	}
	turn := c.adapter.scenario.Turns[c.next]
	if turn.Match != nil && !strings.Contains(in.Text, turn.Match.TextContains) {
		return &agent.FailureError{
			Reason: agent.FailureProtocol,
			Err:    fmt.Errorf("scripted turn %d expects text containing %q", c.next, turn.Match.TextContains),
		}
	}
	c.next++
	stop, done := make(chan struct{}), make(chan struct{})
	c.stop, c.done = stop, done
	safego.Go(func() { c.play(turn.Steps, stop, done) }, func(recovered any) {
		c.finish(done)
		c.emit(&agent.Event{
			Type: agent.EventTurnEnded, TurnStatus: agent.TurnFailed,
			Failure: &agent.FailureError{Reason: agent.FailureProtocol, Err: safego.Recovered(recovered)},
		})
	})
	return nil
}

var errExited = errors.New("scripted session exited")

// Steer accepts input for the running turn; the scenario does not react to it.
func (c *conn) Steer(context.Context, agent.Input) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop == nil {
		return fmt.Errorf("steer scripted session: no running turn: %w", agent.ErrInvalid)
	}
	return nil
}

// Respond hands r to the matching await_respond step, now or when it is reached.
func (c *conn) Respond(_ context.Context, requestID string, r agent.Response) error {
	select {
	case c.response(requestID) <- r:
		return nil
	default:
		return fmt.Errorf("respond to %s: already answered: %w", requestID, agent.ErrInvalid)
	}
}

// SetPermission accepts the documented levels.
func (*conn) SetPermission(_ context.Context, p agent.Permission) error {
	switch p {
	case agent.PermissionDefault, agent.PermissionAuto, agent.PermissionFullAccess:
		return nil
	default:
		return &agent.FailureError{Reason: agent.FailureInvalidPermission, Err: fmt.Errorf("unknown permission %q", p)}
	}
}

// Interrupt stops the running turn at its next wait or await step and plays on_interrupt.
func (c *conn) Interrupt(context.Context) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop != nil {
		select {
		case <-c.stop:
		default:
			close(c.stop)
		}
	}
	return nil
}

// Terminate has no process to signal; it ends the session like Close.
func (c *conn) Terminate(context.Context, process.Signal) error {
	c.markClosed()
	return nil
}

// Close cancels the session and waits for a running turn to stop emitting.
func (c *conn) Close(ctx context.Context) error {
	c.markClosed()
	c.mu.Lock()
	done := c.done
	c.mu.Unlock()
	if done == nil {
		return nil
	}
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("close scripted session: %w", ctx.Err())
	}
}

func (c *conn) markClosed() { c.closeOnce.Do(func() { close(c.closed) }) }

// settle waits for the previous turn's goroutine. The manager sends only after turn.ended, so
// that goroutine has at most its bookkeeping left.
func (c *conn) settle(ctx context.Context) error {
	c.mu.Lock()
	done := c.done
	c.mu.Unlock()
	if done == nil {
		return nil
	}
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for previous scripted turn: %w", ctx.Err())
	}
}

func (c *conn) play(steps []scenarioStep, stop, done chan struct{}) {
	if err := c.run(steps, stop); errors.Is(err, errScriptInterrupted) {
		c.interrupted()
	}
	c.finish(done)
}

func (c *conn) finish(done chan struct{}) {
	c.mu.Lock()
	c.stop = nil
	c.mu.Unlock()
	close(done)
}

// interrupted plays on_interrupt, or ends the turn as interrupted when the scenario has none.
func (c *conn) interrupted() {
	steps := c.adapter.scenario.OnInterrupt
	if len(steps) == 0 {
		c.emit(&agent.Event{Type: agent.EventTurnEnded, TurnStatus: agent.TurnInterrupted})
		return
	}
	if err := c.run(steps, nil); err != nil && !errors.Is(err, errScriptInterrupted) && !errors.Is(err, errScriptClosed) {
		c.adapter.logger.Warn("scripted on_interrupt stopped", "error", err)
	}
}

// run plays steps until they end, Interrupt closes stop, an exit step runs, or Close.
func (c *conn) run(steps []scenarioStep, stop <-chan struct{}) error {
	for i := range steps {
		select {
		case <-c.closed:
			return errScriptClosed // emit nothing more
		default:
		}
		st := &steps[i]
		var err error
		switch {
		case st.WaitMS > 0:
			err = c.adapter.wait(c.closed, stop, st.WaitMS)
		case st.AwaitRespond != "":
			err = c.await(st, stop)
		case st.Exit != nil:
			c.exit(st.Exit)
			return errExited
		default:
			c.emit(c.event(st))
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func (c *conn) await(st *scenarioStep, stop <-chan struct{}) error {
	select {
	case r := <-c.response(st.AwaitRespond):
		if r.Allow {
			return c.run(st.Allow, stop)
		}
		return c.run(st.Deny, stop)
	case <-stop:
		return errScriptInterrupted
	case <-c.closed:
		return fmt.Errorf("await response %s: %w", st.AwaitRespond, errScriptClosed)
	}
}

func (c *conn) response(id string) chan agent.Response {
	c.mu.Lock()
	defer c.mu.Unlock()
	ch, ok := c.responses[id]
	if !ok {
		ch = make(chan agent.Response, 1)
		c.responses[id] = ch
	}
	return ch
}

// exit simulates the process crashing: the manager drops this conn, then session.exited follows.
func (c *conn) exit(f *scenarioFailure) {
	c.mu.Lock()
	c.exited = true
	c.mu.Unlock()
	c.onExit(c)
	c.emit(&agent.Event{Type: agent.EventSessionExited, Failure: f.failure("scripted exit")})
}
