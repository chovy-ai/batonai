// Package stream defines subscriptions, transient replay, and delivery of local daemon events.
package stream

import (
	"context"
	"errors"
	"net/http"
)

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

// Event is a signal that a topic has changed. Business payloads belong to their domain.
type Event struct{ Topic string }

// Notification requests a system notification with an optional internal destination.
type Notification struct {
	Title, Body, Destination string
}

// Badge sets the Dock badge to Count. Zero clears it.
type Badge struct{ Count uint32 }

// Tray sets the visibility and tooltip of the app tray icon.
type Tray struct {
	Visible bool
	Tooltip string
}

// NativeRequest carries exactly one operation and a caller-provided request ID.
type NativeRequest struct {
	ID           string
	Notification *Notification
	Badge        *Badge
	Tray         *Tray
}

// NativeResult is the main process outcome for a native request.
type NativeResult struct {
	ID, Error string
	Success   bool
}

// Frame contains one delivery or a resync instruction. Control errors are not replayed.
type Frame struct {
	Seq    uint64
	Event  *Event
	Native *NativeRequest
	Resync bool
	Error  string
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
	ReportError(message string)
	Deliveries() <-chan Delivery
	Done() <-chan struct{}
	// CloseCode is valid after Done closes.
	CloseCode() int
	Close()
}

// Hub retains the most recent 10,000 entries and at most five minutes of history per audience.
// All methods are concurrency-safe. Publishing after shutdown returns ErrClosed.
//
//go:generate go tool mockgen -destination=streamtest/mock.go -package=streamtest github.com/chovy-ai/batonai/daemon/internal/platform/stream Hub,Client
type Hub interface {
	Connect(Audience) (Client, error)
	Publish(Event) error
	PublishNative(NativeRequest) error
	Close()
}

// Handler is the WebSocket upgrade and frame adapter, mounted by the HTTP composition.
type Handler interface {
	http.Handler
	// Shutdown closes existing sockets and waits for their handlers to exit or the context to expire.
	Shutdown(context.Context) error
}
