package flow

import (
	"context"
	"fmt"

	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// RegisterSandbox records a sandbox process start. When the sandbox reports a different disk, the
// conversations on the lost disk are closed before Register returns, so the sandbox's command queue,
// which pulls only after Register succeeds, never runs their commands (C27). If closing fails here,
// the outbox event written with the disk change closes them later.
func (f *Flows) RegisterSandbox(ctx context.Context, in *sbcontract.RegisterInput) (string, error) {
	res, err := f.Sandboxes.Register(ctx, in)
	if err != nil {
		return "", fmt.Errorf("register sandbox: %w", err)
	}
	if res.DiskReplacedAt != nil {
		if _, err := f.Conversations.CloseSandboxConversations(ctx, res.SandboxID, *res.DiskReplacedAt, convcontract.CloseReasonSandboxReplaced); err != nil {
			return "", fmt.Errorf("close conversations on the replaced disk: %w", err)
		}
	}
	return res.SandboxID, nil
}
