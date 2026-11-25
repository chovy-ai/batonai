package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// EventHandler receives runtime session event batches for a conversation ID.
type EventHandler interface {
	OnEvents(ctx context.Context, conversationID string, events []contract.Event) error
}

// Observer adapts infra/agentrun.Observer callbacks to the queue subdomain's EventHandler.
type Observer struct {
	handler EventHandler
}

var _ agentrun.Observer = (*Observer)(nil)

// NewObserver constructs an agentrun.Observer forwarding events to handler.
func NewObserver(handler EventHandler) *Observer {
	return &Observer{handler: handler}
}

// OnEvents forwards runtime events owned by agentconversation into the queue subdomain.
func (o *Observer) OnEvents(ctx context.Context, session *agentrun.Session, events []agentrun.SessionEvent) error {
	if err := o.handler.OnEvents(ctx, session.Owner.ID, events); err != nil {
		return fmt.Errorf("handle conversation events: %w", err)
	}
	return nil
}
