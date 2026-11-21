// Package streamimpl manages live stream delivery and replay.
package streamimpl

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

const (
	maxHistory = 10_000
	maxAge     = 5 * time.Minute
	maxQueue   = 1024
)

type entry struct {
	frame stream.Frame
	at    time.Time
}

type history struct {
	seq     uint64
	entries []entry
}

func (h *history) prune(now time.Time) {
	for len(h.entries) > 0 && (len(h.entries) > maxHistory || !h.entries[0].at.Add(maxAge).After(now)) {
		h.entries = h.entries[1:]
	}
	if len(h.entries) == 0 {
		h.entries = nil
	}
}

// Hub serializes subscriptions, replay history, and live publication.
type Hub struct {
	mu        sync.Mutex
	clients   map[*client]struct{}
	histories [2]history
	main      *client
	closed    bool
	active    int
	drained   chan struct{}
	clock     clock.Clock
	logger    *slog.Logger
}

var (
	_ stream.Hub        = (*Hub)(nil)
	_ lifecycle.Stopper = (*Hub)(nil)
)

// New creates an empty hub without background work.
func New(clock clock.Clock, logger *slog.Logger) *Hub {
	return &Hub{clients: make(map[*client]struct{}), drained: make(chan struct{}), clock: clock, logger: logger.With("module", "stream")}
}

// ProviderSet binds the streaming contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(stream.Hub), new(*Hub)))

// Connect registers a client and replaces any previous dedicated main connection.
func (h *Hub) Connect(audience stream.Audience) (stream.Client, error) {
	if audience > stream.Main {
		return nil, stream.ErrAudience
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.closed {
		return nil, stream.ErrClosed
	}
	c := &client{
		hub: h, audience: audience, topics: make(map[string]bool),
		queue: make(chan stream.Delivery, maxQueue), done: make(chan struct{}),
	}
	if audience == stream.Main {
		if h.main != nil {
			h.logger.Debug("replace main stream client")
			h.main.close(4000)
		}
		h.main = c
	}
	h.clients[c] = struct{}{}
	h.active++
	return c, nil
}

// Publish advances renderer history and queues a topic event.
func (h *Hub) Publish(topic string, payload any) error {
	return h.publish(stream.Renderer, stream.Frame{Event: &stream.Event{Topic: topic}, Payload: payload})
}

// PublishTo advances audience history and queues a payload without inspecting it.
func (h *Hub) PublishTo(audience stream.Audience, payload any) error {
	if audience > stream.Main {
		return stream.ErrAudience
	}
	return h.publish(audience, stream.Frame{Payload: payload})
}

// Close prevents new work and requests graceful disconnection of each client.
func (h *Hub) Close() {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.closed {
		return
	}
	h.closed = true
	for c := range h.clients {
		c.close(1001)
	}
	if h.active == 0 {
		close(h.drained)
	}
}

// Stopping closes active streams and waits for their owners to finish.
func (h *Hub) Stopping(ctx context.Context, _ error) error {
	h.Close()
	select {
	case <-h.drained:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("drain WebSocket connections: %w", ctx.Err())
	}
}

func (h *Hub) publish(audience stream.Audience, frame stream.Frame) error {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.closed {
		return stream.ErrClosed
	}
	now := h.clock.Now()
	state := &h.histories[audience]
	state.seq++
	frame.Seq = state.seq
	state.entries = append(state.entries, entry{frame: frame, at: now})
	state.prune(now)
	live := stream.Delivery{frame}
	for c := range h.clients {
		if c.audience == audience && c.ready && matches(c.topics, frame) {
			c.enqueue(live)
		}
	}
	return nil
}

type client struct {
	hub      *Hub
	audience stream.Audience
	topics   map[string]bool
	queue    chan stream.Delivery
	done     chan struct{}
	code     int
	ready    bool
	released bool
	acked    uint64
}

var _ stream.Client = (*client)(nil)

func (c *client) Subscribe(topics []string) {
	c.hub.mu.Lock()
	defer c.hub.mu.Unlock()
	confirmed := make([]string, 0, len(topics))
	for _, topic := range topics {
		if topic != "" {
			c.topics[topic] = true
			confirmed = append(confirmed, topic)
		}
	}
	if len(confirmed) > 0 {
		c.enqueue(stream.Delivery{{Subscribed: confirmed}})
	}
}

func (c *client) Unsubscribe(topics []string) {
	c.hub.mu.Lock()
	defer c.hub.mu.Unlock()
	for _, topic := range topics {
		delete(c.topics, topic)
	}
}

func matches(topics map[string]bool, frame stream.Frame) bool {
	return frame.Event == nil || topics[frame.Event.Topic]
}

func (c *client) Resume(after uint64) {
	h := c.hub
	h.mu.Lock()
	defer h.mu.Unlock()
	if c.ready || c.code != 0 {
		return
	}
	state := &h.histories[c.audience]
	state.prune(h.clock.Now())
	oldest := state.seq
	if len(state.entries) > 0 {
		oldest = state.entries[0].frame.Seq - 1
	}
	if after < oldest || after > state.seq {
		c.enqueue(stream.Delivery{{Seq: state.seq, Resync: true}})
		return
	}
	var replay stream.Delivery
	for _, entry := range state.entries {
		if entry.frame.Seq > after && matches(c.topics, entry.frame) {
			replay = append(replay, entry.frame)
		}
	}
	if len(replay) > 0 {
		c.enqueue(replay)
	}
	c.ready = true
}

func (c *client) Ack(seq uint64) {
	c.hub.mu.Lock()
	defer c.hub.mu.Unlock()
	if seq > c.acked && seq <= c.hub.histories[c.audience].seq {
		c.acked = seq
	}
}

func (c *client) ReportError(code int32, msg string) {
	c.hub.mu.Lock()
	defer c.hub.mu.Unlock()
	c.enqueue(stream.Delivery{{Error: &stream.Error{Code: code, Msg: msg}}})
}

func (c *client) Deliveries() <-chan stream.Delivery { return c.queue }
func (c *client) Done() <-chan struct{}              { return c.done }
func (c *client) CloseCode() int                     { return c.code }
func (c *client) Close() {
	c.hub.mu.Lock()
	defer c.hub.mu.Unlock()
	c.close(1000)
	if c.released {
		return
	}
	c.released = true
	c.hub.active--
	if c.hub.closed && c.hub.active == 0 {
		close(c.hub.drained)
	}
}

// enqueue and close require the hub lock.
func (c *client) enqueue(delivery stream.Delivery) {
	if c.code != 0 {
		return
	}
	select {
	case c.queue <- delivery:
	default:
		c.close(stream.BackpressureCode)
	}
}

func (c *client) close(code int) {
	if c.code != 0 {
		return
	}
	c.code = code
	delete(c.hub.clients, c)
	if c.hub.main == c {
		c.hub.main = nil
	}
	close(c.done)
}
