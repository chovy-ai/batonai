package downstream

import (
	"context"
	"encoding/json"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
)

// Publisher emits committed TaskState updates on the delegation stream topic.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ bizdel.Publisher = (*Publisher)(nil)

// NewPublisher constructs a Publisher over stream.Hub.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Publisher{hub: hub, logger: logger.With("module", "delegation")}
}

// Publish sends one delegation_task.updated event to subscribers of the delegation topic.
func (p *Publisher) Publish(ctx context.Context, state *contract.TaskState) {
	if p.hub == nil || state == nil {
		return
	}
	raw, err := json.Marshal(struct {
		Type string              `json:"type"`
		Task *contract.TaskState `json:"task"`
	}{
		Type: contract.EventTaskUpdated,
		Task: state,
	})
	if err != nil {
		p.logger.WarnContext(ctx, "marshal delegation task push", "task_id", state.TaskID, "error", err)
		return
	}
	if err := p.hub.Publish(contract.Topic, string(raw)); err != nil {
		p.logger.WarnContext(ctx, "publish delegation task push", "task_id", state.TaskID, "error", err)
	}
}
