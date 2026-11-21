// Package stream defines subscriptions, transient replay, and delivery of local daemon events.
package stream

import "errors"

// Audience separates browser event delivery from main-process native actions.
type Audience uint8

// Renderer and Main identify the two credential and delivery modes.
const (
	Renderer Audience = iota
	Main
)

// BackpressureCode is the WebSocket close code used when a live queue fills.
const BackpressureCode = 4008

// ErrClosed reports operations attempted after daemon shutdown.
var ErrClosed = errors.New("stream hub is closed")

// ErrAudience reports an unknown audience passed to the hub.
var ErrAudience = errors.New("unknown stream audience")

// Event is a signal that a topic has changed. Business payloads belong to their domain.
type Event struct{ Topic string }

// Frame contains one delivery or a resync instruction. Control errors are not replayed.
type Frame struct {
	Seq        uint64
	Event      *Event
	Payload    any
	Subscribed []string
	Resync     bool
	Error      *Error
}

// Error reports a connection-level problem to the current stream client.
type Error struct {
	Code int32
	Msg  string
}

// Delivery is one live frame or an ordered snapshot of replay history.
type Delivery = []Frame

// Client is a single connection's subscription and bounded delivery queue.
// Its methods are concurrency-safe. Only the socket writer reads Deliveries.
type Client interface {
	Subscribe(topics []string)
	Unsubscribe(topics []string)
	Resume(after uint64)
	Ack(seq uint64)
	ReportError(code int32, msg string)
	Deliveries() <-chan Delivery
	Done() <-chan struct{}
	// CloseCode is valid after Done closes.
	CloseCode() int
	// Close marks the owning connection finished and releases it from the hub.
	Close()
}

// Hub retains the most recent 10,000 entries and at most five minutes of history per audience.
// All methods are concurrency-safe. Publishing after shutdown returns ErrClosed.
//
//go:generate go tool mockgen -destination=streamtest/mock.go -package=streamtest github.com/chovy-ai/batonai/daemon/internal/platform/stream Hub,Client
type Hub interface {
	Connect(Audience) (Client, error)
	// Publish delivers a topic event to subscribers. A nil payload signals a change only.
	Publish(topic string, payload any) error
	// PublishTo delivers an opaque payload to the specified audience.
	// A published payload must remain immutable while the hub retains it.
	PublishTo(audience Audience, payload any) error
	Close()
}
