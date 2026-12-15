package flow

import (
	"context"
	"fmt"

	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// HandleDiskLost closes the conversations that ran on a sandbox's lost disk: those created before
// the vendor instance was replaced or the sandbox was deleted (C27). Runs from outbox sandbox.disk_lost.
func (f *Flows) HandleDiskLost(ctx context.Context, ev *sbcontract.DiskLostEvent) error {
	reason := convcontract.CloseReasonSandboxReplaced
	if ev.Reason == sbcontract.DiskLostReasonDeleted {
		reason = convcontract.CloseReasonSandboxDeleted
	}
	if _, err := f.Conversations.CloseSandboxConversations(ctx, ev.SandboxID, ev.At, reason); err != nil {
		return fmt.Errorf("close conversations of sandbox %s: %w", ev.SandboxID, err)
	}
	return nil
}
