package runtime

import (
	"context"
	"log/slog"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
)

// Publisher emits post-commit IM bot and binding updates on stream.Hub.
type Publisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var (
	_ bizbot.EventPublisher    = (*Publisher)(nil)
	_ bizbridge.EventPublisher = (*Publisher)(nil)
)

// NewPublisher constructs an IM stream publisher.
func NewPublisher(hub stream.Hub, logger *slog.Logger) *Publisher {
	return &Publisher{hub: hub, logger: logger.With("module", "im")}
}

// PublishBotUpdated pushes an im_bot.updated event.
func (p *Publisher) PublishBotUpdated(ctx context.Context, bot *contract.Bot) {
	p.publish(ctx, botUpdatedEvent{Type: contract.EventBotUpdated, Bot: *bot})
}

// PublishBotDeleted pushes an im_bot.deleted event.
func (p *Publisher) PublishBotDeleted(ctx context.Context, botID string) {
	p.publish(ctx, botDeletedEvent{Type: contract.EventBotDeleted, BotID: botID})
}

// PublishBotStatusUpdated pushes an im_bot.status_updated event.
func (p *Publisher) PublishBotStatusUpdated(ctx context.Context, st *bizbot.RuntimeStatusSnapshot) {
	p.publish(ctx, botStatusUpdatedEvent{
		Type:          contract.EventBotStatusUpdated,
		BotID:         st.BotID,
		RuntimeStatus: st.Status,
		LastError:     st.LastError,
		ConnectedAt:   st.ConnectedAt,
		BotExternalID: st.BotExternalID,
		UpdatedAt:     st.UpdatedAt,
	})
}

// PublishBindingUpdated pushes an im_binding.updated event.
func (p *Publisher) PublishBindingUpdated(ctx context.Context, binding *contract.Binding) {
	p.publish(ctx, bindingUpdatedEvent{Type: contract.EventBindingUpdated, Binding: *binding})
}

func (p *Publisher) publish(ctx context.Context, payload any) {
	if err := p.hub.Publish(contract.TopicIM, payload); err != nil {
		p.logger.WarnContext(ctx, "publish im stream event", "topic", contract.TopicIM, "error", err)
	}
}

type botUpdatedEvent struct {
	Type string       `json:"type"`
	Bot  contract.Bot `json:"bot"`
}

type botDeletedEvent struct {
	Type  string `json:"type"`
	BotID string `json:"bot_id"`
}

type botStatusUpdatedEvent struct {
	Type          string                 `json:"type"`
	BotID         string                 `json:"bot_id"`
	RuntimeStatus contract.RuntimeStatus `json:"runtime_status"`
	LastError     string                 `json:"last_error,omitempty"`
	ConnectedAt   *time.Time             `json:"connected_at,omitempty"`
	BotExternalID string                 `json:"bot_external_id,omitempty"`
	UpdatedAt     time.Time              `json:"updated_at"`
}

type bindingUpdatedEvent struct {
	Type    string           `json:"type"`
	Binding contract.Binding `json:"binding"`
}
