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
	responses map[string]chan agent.Response // interaction ID to its answer, created by either side
	keys      map[string]string
	kinds     map[string]agent.ItemKind // item key to kind, so item.completed may omit it
	exited    bool
}

var _ adapter.Conn = (*conn)(nil)

// newConn returns an open connection; it lives until Close or Terminate, not the Open call.
func newConn(a *Adapter, spec *adapter.OpenSpec, emit adapter.Emit) *conn {
	return &conn{
		adapter: a, emit: emit, onExit: spec.OnExit, closed: make(chan struct{}),
		responses: make(map[string]chan agent.Response), kinds: make(map[string]agent.ItemKind), keys: make(map[string]string),
	}
}

// Send takes the next scenario turn. A turn whose match does not fit the input, or no turn
// left, is a protocol failure rather than a silent skip.
func (c *conn) Send(ctx context.Context, in *agent.Input) error {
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
	if !turn.matches(in) {
		return &agent.FailureError{
			Reason: agent.FailureProtocol,
			Err:    fmt.Errorf("scripted turn %d did not match the input or settings", c.next),
		}
	}
	c.next++
	clear(c.keys)
	clear(c.kinds)
	clear(c.responses)
	stop, done := make(chan struct{}), make(chan struct{})
	c.stop, c.done = stop, done
	safego.Go(func() { c.play(turn.Steps, stop, done) }, func(recovered any) {
		c.finish(done)
		c.emit(&agent.Event{
			Type: agent.EventTurnCompleted, TurnStatus: agent.TurnFailed,
			Failure: &agent.FailureError{Reason: agent.FailureProtocol, Err: safego.Recovered(recovered)},
		})
	})
	return nil
}

var errExited = errors.New("scripted session exited")

// Steer accepts input for the running turn; the scenario does not react to it.
func (c *conn) Steer(context.Context, *agent.Input) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop == nil {
		return agent.ErrNoRunningTurn
	}
	return nil
}

// Respond hands r to the matching await_respond step, now or when it is reached.
func (c *conn) Respond(_ context.Context, interactionID string, r agent.Response) error {
	if !agent.InteractionApproval.Accepts(r.Status) && !agent.InteractionQuestion.Accepts(r.Status) {
		return fmt.Errorf("respond to interaction %s: invalid status %q: %w", interactionID, r.Status, agent.ErrInvalid)
	}
	select {
	case c.response(interactionID) <- r:
		return nil
	default:
		return fmt.Errorf("respond to %s: already answered: %w", interactionID, agent.ErrInvalid)
	}
}

// SetPermissionMode accepts the documented levels.
func (*conn) SetPermissionMode(_ context.Context, p agent.PermissionMode) error {
	switch p {
	case agent.PermissionModeDefault, agent.PermissionModeAuto, agent.PermissionModeFullAccess:
		return nil
	default:
		return &agent.FailureError{Reason: agent.FailureInvalidPermission, Err: fmt.Errorf("unknown permission %q", p)}
	}
}

// Interrupt stops the running turn at its next wait or await step and plays on_interrupt.
func (c *conn) Interrupt(context.Context) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop == nil {
		return agent.ErrNoRunningTurn
	}
	select {
	case <-c.stop:
	default:
		close(c.stop)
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

// settle waits for the previous turn's goroutine. The manager sends only after turn.completed, so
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
	err := c.run(steps, stop)
	switch {
	case errors.Is(err, errScriptInterrupted):
		c.interrupted()
	case err != nil && !errors.Is(err, errExited) && !errors.Is(err, errScriptClosed):
		c.emit(&agent.Event{
			Type: agent.EventTurnCompleted, TurnStatus: agent.TurnFailed,
			Failure: &agent.FailureError{Reason: agent.FailureProtocol, Err: err},
		})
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
		c.emit(&agent.Event{Type: agent.EventTurnCompleted, TurnStatus: agent.TurnInterrupted})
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
			var event *agent.Event
			event, err = c.event(st)
			if err == nil {
				c.emit(event)
			}
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func (c *conn) await(st *scenarioStep, stop <-chan struct{}) error {
	id, err := c.eventID("interaction", st.AwaitRespond)
	if err != nil {
		return err
	}
	select {
	case r := <-c.response(id):
		var steps []scenarioStep
		var kind agent.InteractionKind
		switch r.Status {
		case agent.InteractionApproved:
			kind, steps = agent.InteractionApproval, st.Approved
		case agent.InteractionDeclined:
			kind, steps = agent.InteractionApproval, st.Declined
		case agent.InteractionAnswered:
			kind, steps = agent.InteractionQuestion, st.Answered
		case agent.InteractionCancelled:
			kind, steps = agent.InteractionQuestion, st.Cancelled
		case agent.InteractionPending:
			return fmt.Errorf("await interaction %s: status %q: %w", st.AwaitRespond, r.Status, agent.ErrInvalid)
		}
		c.emit(&agent.Event{Type: agent.EventInteractionResolved, Interaction: &agent.Interaction{
			ID: id, Kind: kind, Status: r.Status,
		}})
		return c.run(steps, stop)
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

// exit simulates the process crashing: the manager drops this conn, then session.failed follows.
func (c *conn) exit(f *scenarioFailure) {
	c.mu.Lock()
	c.exited = true
	c.mu.Unlock()
	c.onExit(c)
	c.emit(&agent.Event{Type: agent.EventSessionFailed, Failure: f.failure("scripted exit")})
}

func (turn *scenarioTurn) matches(in *agent.Input) bool {
	match := turn.Match
	return match == nil || (strings.Contains(in.Text, match.TextContains) &&
		matchSetting(match.Model, in.Model) &&
		matchSetting(match.ReasoningEffort, in.ReasoningEffort) &&
		matchSetting(match.ServiceTier, in.ServiceTier))
}

func matchSetting(expected *string, actual string) bool {
	return expected == nil || *expected == actual
}
