// Package sandbox handles sandbox outbox events whose effects land in other modules.
package sandbox

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/server/internal/core/flow"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// TopicHandler handles one JSON-encoded outbox payload.
type TopicHandler func(ctx context.Context, payload []byte) error

// Consumer wires sandbox outbox handlers.
type Consumer struct {
	flows *flow.Flows
}

// New constructs a sandbox Consumer.
func New(flows *flow.Flows) *Consumer {
	return &Consumer{flows: flows}
}

// Register binds all sandbox outbox topics via register.
func (c *Consumer) Register(register func(topic string, handler TopicHandler)) {
	register(contract.OutboxTopicDiskLost, c.handleDiskLost)
}

func (c *Consumer) handleDiskLost(ctx context.Context, raw []byte) error {
	var ev contract.DiskLostEvent
	if err := json.Unmarshal(raw, &ev); err != nil {
		return fmt.Errorf("decode disk_lost payload: %w", err)
	}
	if ev.SandboxID == "" {
		return nil
	}
	if err := c.flows.HandleDiskLost(ctx, &ev); err != nil {
		return fmt.Errorf("handle disk lost: %w", err)
	}
	return nil
}
