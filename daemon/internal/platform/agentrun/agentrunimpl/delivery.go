package agentrunimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Delta coalescing limits (§9.3.16).
const (
	deltaWindow   = 50 * time.Millisecond
	deltaMaxBytes = 32 << 10
)

// delivery calls one session's sink in order on its own goroutine. Consecutive deltas for the
// same item are merged for up to deltaWindow or deltaMaxBytes; any other event first flushes
// the merged text. A sink error or panic stops delivery and reports the failure once.
type delivery struct {
	ctx     context.Context
	clock   clock.Clock
	sink    agentrun.Sink
	logger  *slog.Logger
	onFail  func(error)
	queue   chan *agentrun.Event
	quit    chan struct{}
	finish  chan struct{}
	done    chan struct{}
	quitOne sync.Once
	finOne  sync.Once

	// Owned by the loop goroutine.
	itemID string
	field  agentrun.DeltaField
	text   strings.Builder
	timer  clock.Timer
}

func newDelivery(ctx context.Context, clk clock.Clock, sink agentrun.Sink, size int, logger *slog.Logger, onFail func(error)) *delivery {
	d := &delivery{
		ctx: ctx, clock: clk, sink: sink, logger: logger, onFail: onFail,
		queue: make(chan *agentrun.Event, size), quit: make(chan struct{}), finish: make(chan struct{}), done: make(chan struct{}),
	}
	safego.Go(d.run, func(recovered any) {
		d.fail(fmt.Errorf("run session delivery: %w", safego.Recovered(recovered)))
		close(d.done)
	})
	return d
}

// push queues ev, blocking while the queue is full. It reports false once delivery stopped.
func (d *delivery) push(ev *agentrun.Event) bool {
	select {
	case d.queue <- ev:
		return true
	case <-d.quit:
		return false
	case <-d.done:
		return false
	}
}

// close delivers what is queued, then stops. Events pushed afterwards may be dropped.
func (d *delivery) close() { d.finOne.Do(func() { close(d.finish) }) }

// abort stops delivery without draining the queue.
func (d *delivery) abort() { d.quitOne.Do(func() { close(d.quit) }) }

// wait blocks until the loop has exited or ctx ends.
func (d *delivery) wait(ctx context.Context) error {
	select {
	case <-d.done:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for session delivery: %w", ctx.Err())
	}
}

func (d *delivery) run() {
	defer close(d.done)
	for {
		var tick <-chan time.Time
		if d.timer != nil {
			tick = d.timer.C()
		}
		select {
		case ev := <-d.queue:
			if !d.handle(ev) {
				return
			}
		case <-tick:
			if !d.flush() {
				return
			}
		case <-d.finish:
			d.drain()
			return
		case <-d.quit:
			return
		}
	}
}

func (d *delivery) drain() {
	for {
		select {
		case ev := <-d.queue:
			if !d.handle(ev) {
				return
			}
		default:
			d.flush()
			return
		}
	}
}

func (d *delivery) handle(ev *agentrun.Event) bool {
	if ev.Type == agentrun.EventItemDelta && ev.Delta != nil {
		if d.itemID != "" && (d.itemID != ev.Delta.ID || d.field != ev.Delta.Field) && !d.flush() {
			return false
		}
		if d.itemID == "" {
			d.itemID, d.field = ev.Delta.ID, ev.Delta.Field
			d.timer = d.clock.NewTimer(deltaWindow)
		}
		d.text.WriteString(ev.Delta.Text)
		if d.text.Len() >= deltaMaxBytes {
			return d.flush()
		}
		return true
	}
	return d.flush() && d.deliver(ev)
}

func (d *delivery) flush() bool {
	if d.itemID == "" {
		return true
	}
	if d.timer != nil {
		d.timer.Stop()
		d.timer = nil
	}
	ev := &agentrun.Event{Type: agentrun.EventItemDelta, Delta: &agentrun.Delta{ID: d.itemID, Field: d.field, Text: d.text.String()}}
	d.itemID = ""
	d.text.Reset()
	return d.deliver(ev)
}

func (d *delivery) deliver(ev *agentrun.Event) (ok bool) {
	defer func() {
		if recovered := recover(); recovered != nil {
			d.fail(fmt.Errorf("deliver %s: %w", ev.Type, safego.Recovered(recovered)))
			ok = false
		}
	}()
	if err := d.sink.OnEvent(d.ctx, ev); err != nil {
		d.fail(fmt.Errorf("deliver %s: %w", ev.Type, err))
		return false
	}
	return true
}

func (d *delivery) fail(err error) {
	if panicked, ok := errors.AsType[*safego.PanicError](err); ok {
		d.logger.ErrorContext(d.ctx, "session sink panicked", "error", err, "stack", string(panicked.Stack))
	} else {
		d.logger.WarnContext(d.ctx, "session sink failed", "error", err)
	}
	d.abort()
	d.onFail(err)
}
