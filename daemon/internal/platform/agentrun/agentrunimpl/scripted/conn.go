//go:build dev

package scripted

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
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
	next      int                               // index of the next scenario turn
	stop      chan struct{}                     // closed by Interrupt; nil while idle
	done      chan struct{}                     // closed when the running turn's goroutine ends
	responses map[string]chan agentrun.Response // interaction ID to its answer, created by either side
	keys      map[string]string
	kinds     map[string]agentrun.ItemKind // item key to kind, so item.completed may omit it
	exited    bool
}

var _ adapter.Conn = (*conn)(nil)

func (*conn) OwnsProcess() bool { return true }

// newConn returns an open connection; it lives until Close or Terminate, not the Open call.
func newConn(a *Adapter, spec *adapter.OpenSpec, emit adapter.Emit) *conn {
	return &conn{
		adapter: a, emit: emit, onExit: spec.OnExit, closed: make(chan struct{}),
		responses: make(map[string]chan agentrun.Response), kinds: make(map[string]agentrun.ItemKind), keys: make(map[string]string),
	}
}

// Send takes the next scenario turn. A turn whose match does not fit the input, or no turn
// left, is a protocol failure rather than a silent skip.
func (c *conn) Send(ctx context.Context, in *agentrun.Input) error {
	if err := c.settle(ctx); err != nil {
		return err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	switch {
	case c.exited:
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: errors.New("scripted session exited")}
	case c.stop != nil:
		return agentrun.ErrBusy
	case c.next >= len(c.adapter.scenario.Turns):
		return &agentrun.FailureError{Reason: agentrun.FailureProtocol, Err: fmt.Errorf("no scripted turn %d", c.next)}
	}
	turn := c.adapter.scenario.Turns[c.next]
	if !turn.matches(in) {
		return &agentrun.FailureError{
			Reason: agentrun.FailureProtocol,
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
		c.emit(&agentrun.Event{
			Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed,
			Failure: &agentrun.FailureError{Reason: agentrun.FailureProtocol, Err: safego.Recovered(recovered)},
		})
	})
	return nil
}

var errExited = errors.New("scripted session exited")

// Steer accepts input for the running turn; the scenario does not react to it.
func (c *conn) Steer(context.Context, *agentrun.Input) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop == nil {
		return agentrun.ErrNoRunningTurn
	}
	return nil
}

// Respond hands r to the matching await_respond step, now or when it is reached.
func (c *conn) Respond(_ context.Context, interactionID string, r agentrun.Response) error {
	if !agentrun.InteractionApproval.Accepts(r.Status) && !agentrun.InteractionQuestion.Accepts(r.Status) {
		return fmt.Errorf("respond to interaction %s: invalid status %q: %w", interactionID, r.Status, agentrun.ErrInvalid)
	}
	select {
	case c.response(interactionID) <- r:
		return nil
	default:
		return fmt.Errorf("respond to %s: already answered: %w", interactionID, agentrun.ErrInvalid)
	}
}

// SetPermissionMode accepts the documented levels.
func (*conn) SetPermissionMode(_ context.Context, p agentrun.PermissionMode) error {
	switch p {
	case agentrun.PermissionModeDefault, agentrun.PermissionModeAuto, agentrun.PermissionModeFullAccess:
		return nil
	default:
		return &agentrun.FailureError{Reason: agentrun.FailureInvalidPermission, Err: fmt.Errorf("unknown permission %q", p)}
	}
}

// Interrupt stops the running turn at its next wait or await step and plays on_interrupt.
func (c *conn) Interrupt(context.Context) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stop == nil {
		return agentrun.ErrNoRunningTurn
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
		c.emit(&agentrun.Event{
			Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnFailed,
			Failure: &agentrun.FailureError{Reason: agentrun.FailureProtocol, Err: err},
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
		c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnInterrupted})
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
			var event *agentrun.Event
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
		var kind agentrun.InteractionKind
		switch r.Status {
		case agentrun.InteractionApproved:
			kind, steps = agentrun.InteractionApproval, st.Approved
		case agentrun.InteractionDeclined:
			kind, steps = agentrun.InteractionApproval, st.Declined
		case agentrun.InteractionAnswered:
			kind, steps = agentrun.InteractionQuestion, st.Answered
		case agentrun.InteractionCancelled:
			kind, steps = agentrun.InteractionQuestion, st.Cancelled
		case agentrun.InteractionPending:
			return fmt.Errorf("await interaction %s: status %q: %w", st.AwaitRespond, r.Status, agentrun.ErrInvalid)
		}
		c.emit(&agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: &agentrun.Interaction{
			ID: id, Kind: kind, Status: r.Status,
		}})
		return c.run(steps, stop)
	case <-stop:
		return errScriptInterrupted
	case <-c.closed:
		return fmt.Errorf("await response %s: %w", st.AwaitRespond, errScriptClosed)
	}
}

func (c *conn) response(id string) chan agentrun.Response {
	c.mu.Lock()
	defer c.mu.Unlock()
	ch, ok := c.responses[id]
	if !ok {
		ch = make(chan agentrun.Response, 1)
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
	c.emit(&agentrun.Event{Type: agentrun.EventSessionFailed, Failure: f.failure("scripted exit")})
}

func (turn *scenarioTurn) matches(in *agentrun.Input) bool {
	match := turn.Match
	return match == nil || (strings.Contains(in.Text, match.TextContains) &&
		matchSetting(match.Model, in.Model) &&
		matchSetting(match.ReasoningEffort, in.ReasoningEffort) &&
		matchSetting(match.ServiceTier, in.ServiceTier))
}

func matchSetting(expected *string, actual string) bool {
	return expected == nil || *expected == actual
}
