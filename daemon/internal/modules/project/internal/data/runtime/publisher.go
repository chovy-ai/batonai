package runtime

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/biz/project"
)

// Publisher delivers post-commit project updates over stream.Hub.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ bizproject.EventPublisher = (*Publisher)(nil)

// NewPublisher constructs an EventPublisher backed by stream.Hub.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	return &Publisher{hub: hub, logger: logger.With("module", "project")}
}

// PublishProjectUpdated pushes a committed project summary change.
func (p *Publisher) PublishProjectUpdated(ctx context.Context, listSeq int64, item *contract.Project) {
	p.publish(ctx, contract.TopicProjects, projectSummariesMessage{
		Type:     contract.PushProjectSummary,
		ListSeq:  listSeq,
		Projects: []contract.Project{*item},
	})
}

// PublishProjectDeleted pushes a committed project deletion event.
func (p *Publisher) PublishProjectDeleted(ctx context.Context, projectID string, listSeq int64) {
	p.publish(ctx, contract.TopicProjects, projectDeletedMessage{
		Type:      contract.PushProjectDeleted,
		ProjectID: projectID,
		ListSeq:   listSeq,
	})
}

func (p *Publisher) publish(ctx context.Context, topic string, value any) {
	if err := p.hub.Publish(topic, value); err != nil {
		p.logger.WarnContext(ctx, "publish project change", "topic", topic, "error", err)
	}
}

type projectSummariesMessage struct {
	Type     string             `json:"type"`
	ListSeq  int64              `json:"list_seq"`
	Projects []contract.Project `json:"projects"`
}

type projectDeletedMessage struct {
	Type      string `json:"type"`
	ProjectID string `json:"project_id"`
	ListSeq   int64  `json:"list_seq"`
}
