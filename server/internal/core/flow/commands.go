package flow

import (
	"context"
	"fmt"

	convcontract "github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	sbcontract "github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// Steer records a steered message in conversation and forwards it idempotently to the sandbox executor.
func (f *Flows) Steer(ctx context.Context, workspaceID, conversationID, text string) (string, error) {
	target, err := f.Conversations.PrepareSteer(ctx, workspaceID, conversationID, text)
	if err != nil {
		return "", fmt.Errorf("prepare steer: %w", err)
	}
	if _, err := f.Sandboxes.SteerTurn(ctx, &sbcontract.SteerTurnInput{
		WorkspaceID:     target.WorkspaceID,
		SandboxID:       target.SandboxID,
		NativeSessionID: target.NativeSessionID,
		MessageID:       target.MessageID,
		Text:            target.Text,
	}); err != nil {
		return "", fmt.Errorf("forward steer to sandbox: %w", err)
	}
	return target.MessageID, nil
}

// Interrupt marks the active turn interrupted and forwards Interrupt idempotently to the sandbox executor.
func (f *Flows) Interrupt(ctx context.Context, workspaceID, conversationID string) error {
	target, err := f.Conversations.PrepareInterrupt(ctx, workspaceID, conversationID)
	if err != nil {
		return fmt.Errorf("prepare interrupt: %w", err)
	}
	if target.NativeSessionID == "" {
		return nil
	}
	if _, err := f.Sandboxes.InterruptTurn(ctx, target.WorkspaceID, target.SandboxID, target.NativeSessionID, target.TurnID); err != nil {
		return fmt.Errorf("forward interrupt to sandbox: %w", err)
	}
	return nil
}

// InterruptByIDs is invoked by the outbox consumer after malformed-event invalidation (§7.3).
func (f *Flows) InterruptByIDs(ctx context.Context, conversationID, nativeSessionID, turnID string) error {
	sess, err := f.Conversations.Get(ctx, "", conversationID)
	if err != nil {
		return fmt.Errorf("load conversation for interrupt: %w", err)
	}
	if nativeSessionID == "" {
		nativeSessionID = sess.ActiveNativeSessionID
	}
	if nativeSessionID == "" {
		return nil
	}
	if _, err := f.Sandboxes.InterruptTurn(ctx, sess.WorkspaceID, sess.SandboxID, nativeSessionID, turnID); err != nil {
		return fmt.Errorf("forward outbox interrupt to sandbox: %w", err)
	}
	return nil
}

// RespondInteraction persists the interaction response and delivers it idempotently to the sandbox executor.
func (f *Flows) RespondInteraction(ctx context.Context, in *convcontract.RespondInteractionInput) error {
	target, err := f.Conversations.RecordInteractionResponse(ctx, in)
	if err != nil {
		return fmt.Errorf("record interaction response: %w", err)
	}
	if target.NativeSessionID == "" {
		return nil
	}
	if _, err := f.Sandboxes.RespondInteraction(ctx, &sbcontract.RespondInteractionInput{
		WorkspaceID:     target.WorkspaceID,
		SandboxID:       target.SandboxID,
		NativeSessionID: target.NativeSessionID,
		InteractionID:   target.InteractionID,
		Status:          target.Status,
		Scope:           target.Scope,
		Answers:         target.Answers,
		Msg:             target.Msg,
	}); err != nil {
		return fmt.Errorf("forward interaction response to sandbox: %w", err)
	}
	return nil
}

// StopBackgroundTasks cancels active provider background tasks on the sandbox executor.
func (f *Flows) StopBackgroundTasks(ctx context.Context, workspaceID, conversationID string, taskRefs []string) error {
	target, err := f.Conversations.PrepareStopBackgroundTasks(ctx, workspaceID, conversationID, taskRefs)
	if err != nil {
		return fmt.Errorf("prepare stop background tasks: %w", err)
	}
	if _, err := f.Sandboxes.StopBackgroundTasks(ctx, target.WorkspaceID, target.SandboxID, target.NativeSessionID, target.TaskRefs); err != nil {
		return fmt.Errorf("forward stop background tasks to sandbox: %w", err)
	}
	return nil
}

// DeleteConversation deletes the conversation record and closes any active native session on the sandbox.
func (f *Flows) DeleteConversation(ctx context.Context, workspaceID, conversationID string) error {
	res, err := f.Conversations.Delete(ctx, workspaceID, conversationID)
	if err != nil {
		return fmt.Errorf("delete conversation: %w", err)
	}
	if res.NativeSessionID != "" {
		_, _ = f.Sandboxes.CloseSession(ctx, res.WorkspaceID, res.SandboxID, res.NativeSessionID) //nolint:errcheck // best-effort close after conversation deletion
	}
	return nil
}
