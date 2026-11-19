//go:build dev

// Package scenario wires the dev scenario provider to the verification stream.
package scenario

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Replay delivers one scripted sequence to a payload sink.
type Replay func(context.Context, func([]byte) error) error

// Starter makes a configured scenario available for stream replay on startup.
type Starter struct {
	replay Replay
	hub    stream.Hub
}

var _ lifecycle.Starter = (*Starter)(nil)

// New assembles the dev-only scenario runner.
func New(replay Replay, hub stream.Hub) *Starter {
	return &Starter{replay: replay, hub: hub}
}

// Starting runs the scenario once.
func (s *Starter) Starting(ctx context.Context) error {
	if err := s.replay(ctx, s.publish); err != nil {
		return fmt.Errorf("run development scenario: %w", err)
	}
	return nil
}

func (s *Starter) publish(payload []byte) error {
	if err := s.hub.Publish("scenario", payload); err != nil {
		return fmt.Errorf("publish dev scenario event: %w", err)
	}
	return nil
}
