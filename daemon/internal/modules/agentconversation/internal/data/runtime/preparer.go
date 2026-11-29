package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// Preparer adapts the read-only business callback and builds transient provider launch configuration.
type Preparer struct {
	gateway *Gateway
	queue   *queue.SubmissionQueue
}

// NewPreparer constructs the owner callback registered during assembly.
func NewPreparer(gateway *Gateway, q *queue.SubmissionQueue) *Preparer {
	return &Preparer{gateway: gateway, queue: q}
}

// PrepareTurn uses the supplied current session without reading it again.
func (p *Preparer) PrepareTurn(ctx context.Context, session *agentrun.Session, request *agentrun.TurnRequest) (agentrun.TurnPreparation, error) {
	current := toRuntimeSession(session)
	prepared, err := p.queue.PrepareTurn(ctx, &current, request)
	if err != nil {
		return agentrun.TurnPreparation{}, fmt.Errorf("prepare owner turn: %w", err)
	}
	out := agentrun.TurnPreparation{Hold: prepared.Hold, Settings: prepared.Settings, Context: prepared.Input.Context, ReferencePrefix: prepared.Input.ReferencePrefix, PromptPrefix: prepared.Input.PromptPrefix, ObserveWorkspace: prepared.Input.ObserveWorkspace}
	if !prepared.Hold {
		out.Launch = p.gateway.buildLaunch(prepared.Input.Launch)
		if p.gateway.tools.Mentions != nil {
			out.Context += "\n" + p.gateway.tools.Mentions(request.Submission.Item)
		}
	}
	for _, ev := range prepared.Events {
		out.Events = append(out.Events, agentrun.AppendEvent{Type: ev.Type, Payload: ev.Payload})
	}
	return out, nil
}
