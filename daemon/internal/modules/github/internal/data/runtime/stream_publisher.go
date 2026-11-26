package runtime

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizauth "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/auth"
)

// StreamPublisher delivers GitHub authentication updates over stream.Hub.
type StreamPublisher struct {
	hub    stream.Hub
	logger *slog.Logger
}

var _ bizauth.EventPublisher = (*StreamPublisher)(nil)

// NewStreamPublisher constructs a StreamPublisher backed by stream.Hub.
func NewStreamPublisher(hub stream.Hub, logger *slog.Logger) *StreamPublisher {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &StreamPublisher{
		hub:    hub,
		logger: logger.With("module", "github"),
	}
}

// PublishLoginUpdated pushes a `github_auth.login_updated` frame on topic `github_auth`.
func (p *StreamPublisher) PublishLoginUpdated(ctx context.Context, session *contract.LoginSession) {
	if p.hub == nil || session == nil {
		return
	}
	p.publish(ctx, loginUpdatedMessage{
		Type:    contract.PushLoginUpdated,
		Session: *session,
	})
}

// PublishAuthUpdated pushes a `github_auth.updated` frame on topic `github_auth`.
func (p *StreamPublisher) PublishAuthUpdated(ctx context.Context, status *contract.AuthStatus) {
	if p.hub == nil || status == nil {
		return
	}
	p.publish(ctx, authUpdatedMessage{
		Type: contract.PushAuthUpdated,
		Auth: *status,
	})
}

func (p *StreamPublisher) publish(ctx context.Context, payload any) {
	if err := p.hub.Publish(contract.TopicGitHubAuth, payload); err != nil {
		p.logger.WarnContext(ctx, "publish github auth event", "topic", contract.TopicGitHubAuth, "error", err)
	}
}

type loginUpdatedMessage struct {
	Type    string                `json:"type"`
	Session contract.LoginSession `json:"session"`
}

type authUpdatedMessage struct {
	Type string              `json:"type"`
	Auth contract.AuthStatus `json:"auth"`
}
