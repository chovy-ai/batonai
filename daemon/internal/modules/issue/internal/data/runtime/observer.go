package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
)

// Observer adapts agentrun.Observer callbacks to the issue execution Engine.
type Observer struct {
	engine *execution.Engine
}

var _ agentrun.Observer = (*Observer)(nil)

// NewObserver constructs an agentrun.Observer delegating to engine.
func NewObserver(engine *execution.Engine) *Observer {
	return &Observer{engine: engine}
}

// OnEvents forwards committed runtime events to the execution Engine inside the runtime transaction.
func (o *Observer) OnEvents(ctx context.Context, rt *agentrun.Session, events []agentrun.SessionEvent) error {
	mapped := fromAgentRun(rt)
	if err := o.engine.OnEvents(ctx, &mapped, events); err != nil {
		return fmt.Errorf("handle issue runtime events: %w", err)
	}
	return nil
}
