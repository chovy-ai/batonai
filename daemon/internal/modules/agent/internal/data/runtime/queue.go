package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
)

// Preparer converts the agent's launch snapshot into runtime-neutral preparation.
type Preparer struct {
	gateway  *Gateway
	sessions *bizsession.AgentSession
}

// NewPreparer constructs the callback registered for agent-owned queues.
func NewPreparer(g *Gateway, s *bizsession.AgentSession) *Preparer { return &Preparer{g, s} }

// PrepareTurn runs in the queue transaction; all memory writes are deferred until commit.
func (p *Preparer) PrepareTurn(ctx context.Context, rt *agentrun.Session, request *agentrun.TurnRequest) (agentrun.TurnPreparation, error) {
	mapped := fromAgentRun(rt)
	out, err := p.sessions.PrepareTurn(ctx, &mapped, request)
	if err != nil {
		return agentrun.TurnPreparation{}, fmt.Errorf("prepare agent runtime turn: %w", err)
	}
	if out.Hold {
		return agentrun.TurnPreparation{Hold: true}, nil
	}
	contextText := out.Context
	if p.gateway.tools.Mentions != nil {
		contextText += "\n" + p.gateway.tools.Mentions(request.Submission.Item)
	}
	return agentrun.TurnPreparation{Settings: out.Settings, Launch: p.gateway.buildLaunch(out.Launch), Context: contextText, ObserveWorkspace: true}, nil
}

// Submit admits an opaque agent input through the runtime queue.
func (g *Gateway) Submit(ctx context.Context, id string, in *contract.RuntimeSubmitInput) (contract.SubmitResult, error) {
	out, err := g.runtime.Submit(ctx, id, in)
	if err != nil {
		return out, fmt.Errorf("submit agent input: %w", err)
	}
	return out, nil
}

// GetQueue reads queued inputs.
func (g *Gateway) GetQueue(ctx context.Context, id string) (contract.QueueContent, error) {
	out, err := g.runtime.GetQueue(ctx, id)
	if err != nil {
		return out, fmt.Errorf("read agent queue: %w", err)
	}
	return out, nil
}

// UpdateQueue applies a revision-checked command.
func (g *Gateway) UpdateQueue(ctx context.Context, id string, in *contract.QueueAction) (contract.QueueResult, error) {
	out, err := g.runtime.UpdateQueue(ctx, id, in)
	if err != nil {
		return out, fmt.Errorf("update agent queue: %w", err)
	}
	return out, nil
}

// HoldQueue pauses the queue after a user interrupt, including an empty queue.
func (g *Gateway) HoldQueue(ctx context.Context, id string) (contract.QueueResult, error) {
	out, err := g.runtime.HoldQueue(ctx, id, nil)
	if err != nil {
		return out, fmt.Errorf("hold agent queue: %w", err)
	}
	return out, nil
}

// CancelChild stops only the delegated round selected by the caller.
func (g *Gateway) CancelChild(ctx context.Context, parent, id, turn string) (bizsession.Followup, error) {
	follow, err := g.runtime.CancelChild(ctx, parent, id, turn)
	return toFollowup(follow), err
}
