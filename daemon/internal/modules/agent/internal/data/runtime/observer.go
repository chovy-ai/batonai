package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
)

// Observer adapts agentrun.Observer callbacks to the AgentSession business object.
type Observer struct {
	sessions *bizsession.AgentSession
}

var _ agentrun.Observer = (*Observer)(nil)

// NewObserver constructs an agentrun.Observer delegating to sessions.
func NewObserver(sessions *bizsession.AgentSession) *Observer {
	return &Observer{sessions: sessions}
}

// OnEvents forwards committed runtime events to AgentSession within the runtime transaction.
func (o *Observer) OnEvents(ctx context.Context, rt *agentrun.Session, events []agentrun.SessionEvent) error {
	mapped := fromAgentRun(rt)
	if err := o.sessions.OnEvents(ctx, &mapped, events); err != nil {
		return fmt.Errorf("handle agent runtime events: %w", err)
	}
	return nil
}
