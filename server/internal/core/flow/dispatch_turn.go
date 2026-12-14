// Package flow orchestrates cross-module operations between conversation and sandbox (docs/server-design.md S18, §7.1).
package flow

import (
	"context"
	"errors"
	"fmt"

	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// Flows holds contract references for cross-module orchestration (no tables, no transactions, no principal).
type Flows struct {
	Conversations convcontract.Service
	Sandboxes     sbcontract.Service
}

// New constructs the cross-module flow coordinator.
func New(conversations convcontract.Service, sandboxes sbcontract.Service) *Flows {
	return &Flows{Conversations: conversations, Sandboxes: sandboxes}
}

// DispatchTurn executes the outbox-driven turn dispatch workflow (§7.1, C18):
// PrepareTurnDispatch -> EnsureAwake -> (optional Close retired) -> OpenSession -> SendTurn -> RecordTurnDispatched.
func (f *Flows) DispatchTurn(ctx context.Context, conversationID, turnID string) error {
	plan, err := f.Conversations.PrepareTurnDispatch(ctx, conversationID, turnID)
	if err != nil {
		if errors.Is(err, convcontract.ErrNoRunningTurn) || errors.Is(err, convcontract.ErrNotFound) {
			return nil
		}
		return fmt.Errorf("prepare turn dispatch: %w", err)
	}

	if _, err := f.Sandboxes.EnsureAwake(ctx, plan.WorkspaceID, plan.SandboxID); err != nil {
		return fmt.Errorf("ensure sandbox awake: %w", err)
	}

	if plan.RetiredNativeID != "" {
		_, _ = f.Sandboxes.CloseSession(ctx, plan.WorkspaceID, plan.SandboxID, plan.RetiredNativeID) //nolint:errcheck // best-effort close of retired native handle
	}

	launch := &sbcontract.LaunchConfig{
		Instructions:           plan.Instructions,
		DisableNativeSubagents: true,
	}
	if plan.NeedOpen {
		if _, err := f.Sandboxes.OpenSession(ctx, &sbcontract.OpenSessionInput{
			WorkspaceID:     plan.WorkspaceID,
			SandboxID:       plan.SandboxID,
			NativeSessionID: plan.NativeSessionID,
			ConversationID:  plan.ConversationID,
			Provider:        plan.Provider,
			Cwd:             plan.Cwd,
			Home:            plan.Home,
			Model:           plan.Model,
			ReasoningEffort: plan.ReasoningEffort,
			PermissionMode:  plan.PermissionMode,
			NativeRef:       plan.NativeRef,
			Launch:          launch,
		}); err != nil {
			return fmt.Errorf("open executor native session: %w", err)
		}
	}

	promptText := plan.Text
	if plan.HandoffContext != "" {
		promptText = plan.HandoffContext + "\n" + promptText
	}
	res, err := f.Sandboxes.SendTurn(ctx, &sbcontract.SendTurnInput{
		WorkspaceID:     plan.WorkspaceID,
		SandboxID:       plan.SandboxID,
		NativeSessionID: plan.NativeSessionID,
		TurnID:          plan.TurnID,
		Text:            promptText,
		Compact:         plan.Compact,
		Model:           plan.Model,
		ReasoningEffort: plan.ReasoningEffort,
		Speed:           plan.Speed,
		Launch:          launch,
	})
	if err != nil {
		if errors.Is(err, sbcontract.ErrInvalidArgument) {
			_ = f.Conversations.FailTurnDispatch(ctx, plan.ConversationID, plan.TurnID, 100002, err.Error()) //nolint:errcheck // best-effort permanent failure record
			return nil
		}
		return fmt.Errorf("send executor turn: %w", err)
	}

	if err := f.Conversations.RecordTurnDispatched(ctx, plan.ConversationID, plan.TurnID, res.Instance.InstanceID); err != nil {
		return fmt.Errorf("record dispatched turn instance: %w", err)
	}
	return nil
}
