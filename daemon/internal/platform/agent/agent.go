// Package agent defines the minimal agent provider contract. Only the dev-only scripted
// implementation exists until real providers are designed with the business modules.
package agent

import (
	"context"
	"encoding/json"
)

// Event is one scripted response, delivered in file order.
type Event struct {
	Output   json.RawMessage `json:"output,omitempty"`
	Approval json.RawMessage `json:"approval_request,omitempty"`
	Exit     json.RawMessage `json:"exit,omitempty"`
}

// Sink receives one run's deterministic output, requests and exit.
type Sink interface {
	Receive(context.Context, Event) error
}

// Provider executes a scripted scenario for one caller.
type Provider interface {
	Run(context.Context, Sink) error
}

// SinkFunc adapts one execution callback to a Sink.
type SinkFunc func(context.Context, Event) error

// Receive delivers an event to that execution callback.
func (f SinkFunc) Receive(ctx context.Context, event Event) error { return f(ctx, event) }
