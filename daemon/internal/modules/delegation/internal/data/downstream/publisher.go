package downstream

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

// Publisher emits committed card state on the shared delegation topic.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

// NewPublisher constructs a stream-backed publisher.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher { return &Publisher{hub, logger} }

// Publish records a stream failure with the task identifier rather than hiding it.
func (p *Publisher) Publish(ctx context.Context, state *contract.TaskState) {
	if err := p.hub.Publish(contract.Topic, struct {
		Type string              `json:"type"`
		Task *contract.TaskState `json:"task"`
	}{contract.EventTaskUpdated, state}); err != nil {
		p.logger.WarnContext(ctx, "publish delegation state", "task_id", state.TaskID, "error", err)
	}
}
