package flow

import (
	"context"
	"fmt"
)

// HandleTurnEnded runs post-turn follow-ups asynchronously from outbox (§7.1):
// synthesizes a conversation title on the sandbox if still pending.
func (f *Flows) HandleTurnEnded(ctx context.Context, conversationID string) error {
	plan, err := f.Conversations.PrepareTitleGeneration(ctx, conversationID)
	if err != nil {
		return fmt.Errorf("prepare title generation: %w", err)
	}
	if !plan.Needed {
		return nil
	}
	title, err := f.Sandboxes.GenerateTitle(ctx, plan.WorkspaceID, plan.SandboxID, plan.Provider, plan.Model, plan.PromptText)
	if err != nil {
		return fmt.Errorf("generate title via sandbox: %w", err)
	}
	if err := f.Conversations.ApplyGeneratedTitle(ctx, plan.ConversationID, title); err != nil {
		return fmt.Errorf("apply generated title: %w", err)
	}
	return nil
}
