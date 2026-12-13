package agentrunimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// scriptAdapter is a scripted provider: a new native session reports "native-N", each Send emits
// turn.started, an echoed assistant item and turn.completed unless the turn is held open.
type scriptAdapter struct {
	mu     sync.Mutex
	opened []string // NativeRef passed to each Open
	conns  []*scriptConn
	hold   bool // keep turns running until Interrupt
}

func (a *scriptAdapter) Models(context.Context) ([]agentrun.Model, error) {
	return []agentrun.Model{{ID: "m", Default: true}}, nil
}

func (a *scriptAdapter) Probe(context.Context) (agentrun.Runtime, error) {
	return agentrun.Runtime{Available: true, Version: "1"}, nil
}

func (a *scriptAdapter) Open(_ context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.opened = append(a.opened, spec.NativeRef)
	c := &scriptConn{adapter: a, emit: emit, onExit: spec.OnExit, hold: a.hold}
	a.conns = append(a.conns, c)
	if spec.NativeRef == "" {
		emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: fmt.Sprintf("native-%d", len(a.opened))})
	}
	return c, nil
}

func (a *scriptAdapter) openedRefs() []string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return append([]string(nil), a.opened...)
}

func (a *scriptAdapter) lastConn() *scriptConn {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.conns[len(a.conns)-1]
}

type scriptConn struct {
	adapter *scriptAdapter
	emit    adapterkit.Emit
	onExit  func(adapterkit.Conn)
	hold    bool
	turns   int
	steered []string
	closed  bool
}

func (*scriptConn) OwnsProcess() bool { return true }

func (c *scriptConn) Send(_ context.Context, in *agentrun.Input) error {
	c.turns++
	ref := fmt.Sprintf("turn-%d", c.turns)
	c.emit(&agentrun.Event{Type: agentrun.EventTurnStarted, TurnRef: ref})
	text := "echo: " + in.Text
	c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: ref + "-text", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: &text,
	}})
	if !c.hold {
		c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnCompleted})
	}
	return nil
}

func (c *scriptConn) Steer(_ context.Context, in *agentrun.Input) error {
	c.steered = append(c.steered, in.Text)
	return nil
}

func (*scriptConn) Respond(context.Context, string, agentrun.Response) error { return nil }

func (*scriptConn) SetPermissionMode(context.Context, agentrun.PermissionMode) error { return nil }

func (c *scriptConn) Interrupt(context.Context) error {
	c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnStatus: agentrun.TurnInterrupted})
	return nil
}

func (*scriptConn) Terminate(context.Context, process.Signal) error { return nil }

func (c *scriptConn) Close(context.Context) error {
	c.closed = true
	return nil
}

// exit simulates the provider process ending unexpectedly.
func (c *scriptConn) exit() {
	c.onExit(c)
	c.emit(&agentrun.Event{Type: agentrun.EventSessionFailed, Failure: &agentrun.FailureError{
		Reason: agentrun.FailureTransport, Err: errors.New("process exited"),
	}})
}

// recorder is a Sink that lets a test wait for events.
type recorder struct {
	mu     sync.Mutex
	events []agentrun.Event
	added  chan struct{}
}

func newRecorder() *recorder { return &recorder{added: make(chan struct{}, 1)} }

func (r *recorder) OnEvent(_ context.Context, ev *agentrun.Event) error {
	r.mu.Lock()
	r.events = append(r.events, *ev)
	r.mu.Unlock()
	select {
	case r.added <- struct{}{}:
	default:
	}
	return nil
}

// waitFor blocks until the sink has received count events of type typ.
func (r *recorder) waitFor(t *testing.T, typ agentrun.EventType, count int) []agentrun.Event {
	t.Helper()
	deadline := time.After(5 * time.Second)
	for {
		r.mu.Lock()
		seen := 0
		for i := range r.events {
			if r.events[i].Type == typ {
				seen++
			}
		}
		events := append([]agentrun.Event(nil), r.events...)
		r.mu.Unlock()
		if seen >= count {
			return events
		}
		select {
		case <-r.added:
		case <-deadline:
			t.Fatalf("timed out waiting for %d %s events; got %+v", count, typ, events)
		}
	}
}

func newTestManager(t *testing.T, adapter *scriptAdapter, maxTurns int) *Manager {
	t.Helper()
	cfg := &config.Config{Agents: config.Agents{MaxRunningTurns: maxTurns, MaxIdleProcesses: 8, IdleTimeoutMinutes: 30}}
	m := NewManager(cfg, Adapters{agentrun.ProviderScripted: adapter}, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler))
	t.Cleanup(func() {
		if err := m.Stopping(context.WithoutCancel(t.Context()), nil); err != nil {
			t.Error(err)
		}
	})
	return m
}

func startSession(t *testing.T, m *Manager, nativeRef string) (string, *recorder) {
	t.Helper()
	sink := newRecorder()
	id, err := m.Start(t.Context(), &agentrun.Spec{Provider: agentrun.ProviderScripted, Cwd: t.TempDir(), NativeRef: nativeRef}, sink)
	if err != nil {
		t.Fatal(err)
	}
	return id, sink
}

func TestOpenSendAndReceiveInOrder(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{}
	m := newTestManager(t, adapter, 4)
	id, sink := startSession(t, m, "")
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "hello"}); err != nil {
		t.Fatal(err)
	}
	events := sink.waitFor(t, agentrun.EventTurnCompleted, 1)
	var types []agentrun.EventType
	for i := range events {
		types = append(types, events[i].Type)
	}
	want := []agentrun.EventType{agentrun.EventSessionUpdated, agentrun.EventTurnStarted, agentrun.EventItemCompleted, agentrun.EventTurnCompleted}
	if fmt.Sprint(types) != fmt.Sprint(want) {
		t.Fatalf("events = %v, want %v", types, want)
	}
	if events[0].NativeRef != "native-1" || *events[2].Item.Text != "echo: hello" {
		t.Fatalf("unexpected payloads: %+v", events)
	}
}

func TestResumeOpensFromNativeRef(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{}
	m := newTestManager(t, adapter, 4)
	id, sink := startSession(t, m, "native-saved")
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "again"}); err != nil {
		t.Fatal(err)
	}
	events := sink.waitFor(t, agentrun.EventTurnCompleted, 1)
	if refs := adapter.openedRefs(); len(refs) != 1 || refs[0] != "native-saved" {
		t.Fatalf("opened refs = %v", refs)
	}
	if events[0].Type == agentrun.EventSessionUpdated {
		t.Fatal("a resumed session reported a new native reference")
	}
}

func TestProcessExitReportsFailureAndReopensOnNextSend(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{}
	m := newTestManager(t, adapter, 4)
	id, sink := startSession(t, m, "")
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "one"}); err != nil {
		t.Fatal(err)
	}
	sink.waitFor(t, agentrun.EventTurnCompleted, 1)
	adapter.lastConn().exit()
	events := sink.waitFor(t, agentrun.EventSessionFailed, 1)
	if failure := events[len(events)-1].Failure; failure == nil || failure.Reason != agentrun.FailureTransport {
		t.Fatalf("session.failed = %+v", events[len(events)-1])
	}
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "two"}); err != nil {
		t.Fatal(err)
	}
	sink.waitFor(t, agentrun.EventTurnCompleted, 2)
	if refs := adapter.openedRefs(); len(refs) != 2 || refs[1] != "native-1" {
		t.Fatalf("opened refs = %v, want a reopen from native-1", refs)
	}
}

func TestInterruptSteerAndBusy(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{hold: true}
	m := newTestManager(t, adapter, 4)
	id, sink := startSession(t, m, "")
	if err := m.Steer(t.Context(), id, &agentrun.Input{Text: "early"}); !errors.Is(err, agentrun.ErrNoRunningTurn) {
		t.Fatalf("steer while idle = %v", err)
	}
	if err := m.Interrupt(t.Context(), id); !errors.Is(err, agentrun.ErrNoRunningTurn) {
		t.Fatalf("interrupt while idle = %v", err)
	}
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "long"}); err != nil {
		t.Fatal(err)
	}
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "second"}); !errors.Is(err, agentrun.ErrBusy) {
		t.Fatalf("second send = %v, want ErrBusy", err)
	}
	if err := m.Steer(t.Context(), id, &agentrun.Input{Text: "more"}); err != nil {
		t.Fatal(err)
	}
	if err := m.Interrupt(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	events := sink.waitFor(t, agentrun.EventTurnCompleted, 1)
	if last := events[len(events)-1]; last.TurnStatus != agentrun.TurnInterrupted {
		t.Fatalf("turn.completed = %+v", last)
	}
	if steered := adapter.lastConn().steered; len(steered) != 1 || steered[0] != "more" {
		t.Fatalf("steered = %v", steered)
	}
}

func TestRunningTurnLimit(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{hold: true}
	m := newTestManager(t, adapter, 1)
	first, firstSink := startSession(t, m, "")
	second, _ := startSession(t, m, "")
	if err := m.Send(t.Context(), first, &agentrun.Input{Text: "a"}); err != nil {
		t.Fatal(err)
	}
	if err := m.Send(t.Context(), second, &agentrun.Input{Text: "b"}); !errors.Is(err, agentrun.ErrTurnLimit) {
		t.Fatalf("send at capacity = %v, want ErrTurnLimit", err)
	}
	if err := m.Interrupt(t.Context(), first); err != nil {
		t.Fatal(err)
	}
	firstSink.waitFor(t, agentrun.EventTurnCompleted, 1)
	if err := m.Send(t.Context(), second, &agentrun.Input{Text: "b"}); err != nil {
		t.Fatalf("send after a slot freed = %v", err)
	}
}

func TestCloseForgetsSession(t *testing.T) {
	t.Parallel()
	adapter := &scriptAdapter{}
	m := newTestManager(t, adapter, 4)
	id, sink := startSession(t, m, "")
	sink.waitFor(t, agentrun.EventSessionUpdated, 1)
	if err := m.Close(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	if !adapter.lastConn().closed {
		t.Fatal("connection was not closed")
	}
	if err := m.Send(t.Context(), id, &agentrun.Input{Text: "late"}); !errors.Is(err, agentrun.ErrUnknownSession) {
		t.Fatalf("send after close = %v", err)
	}
}
