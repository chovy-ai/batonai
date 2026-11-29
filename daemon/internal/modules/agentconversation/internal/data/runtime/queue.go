package runtime

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func queueError(err error) error {
	if errors.Is(err, agentrun.ErrInvalid) {
		return fmt.Errorf("validate queued input: %w: %w", contract.ErrInvalidItem, err)
	}
	return err
}

// Submit accepts an owner-validated runtime input.
func (g *Gateway) Submit(ctx context.Context, id string, in *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error) {
	out, err := g.agents.Submit(ctx, id, in)
	return out, queueError(err)
}

// GetQueue reads the runtime queue snapshot.
func (g *Gateway) GetQueue(ctx context.Context, id string) (contract.QueueContent, error) {
	out, err := g.agents.GetQueue(ctx, id)
	return out, queueError(err)
}

// UpdateQueue applies a revision-checked queue operation.
func (g *Gateway) UpdateQueue(ctx context.Context, id string, action *contract.QueueAction) (contract.QueueResult, error) {
	out, err := g.agents.UpdateQueue(ctx, id, action)
	return out, queueError(err)
}

// HoldQueue pauses a queue without revision checking.
func (g *Gateway) HoldQueue(ctx context.Context, id string, reason *errs.Error) (contract.QueueResult, error) {
	out, err := g.agents.HoldQueue(ctx, id, reason)
	return out, queueError(err)
}

// TakeQueued removes a waiting input for transfer.
func (g *Gateway) TakeQueued(ctx context.Context, id, submissionID string, revision int64) (contract.TakeResult, error) {
	out, err := g.agents.TakeQueued(ctx, id, submissionID, revision)
	return out, queueError(err)
}

// QueueStates reads runtime queue summaries.
func (g *Gateway) QueueStates(ctx context.Context, ids []string) (map[string]contract.QueueState, error) {
	out, err := g.agents.QueueStates(ctx, ids)
	return out, queueError(err)
}

// SubmissionForRequest reads an accepted request before owner archive checks.
func (g *Gateway) SubmissionForRequest(ctx context.Context, id, requestID string) (contract.Submission, bool, error) {
	out, found, err := g.agents.SubmissionForRequest(ctx, id, requestID)
	return out, found, queueError(err)
}
