// Package flow orchestrates cross-module operations between conversation and sandbox (docs/server-design.md S18, §7.1).
package flow

import (
	"context"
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

// CreateConversation binds a new conversation to the given sandbox, or to the caller's sandbox when
// none is given (phase 1: one sandbox per user).
func (f *Flows) CreateConversation(ctx context.Context, in *convcontract.CreateInput) (convcontract.Conversation, error) {
	var (
		sb  sbcontract.Sandbox
		err error
	)
	if in.SandboxID != "" {
		sb, err = f.Sandboxes.Get(ctx, in.WorkspaceID, in.SandboxID)
	} else {
		sb, err = f.Sandboxes.PickForUser(ctx, in.WorkspaceID, in.UserID)
	}
	if err != nil {
		return convcontract.Conversation{}, fmt.Errorf("resolve conversation sandbox: %w", err)
	}
	create := *in
	create.SandboxID = sb.ID
	conv, err := f.Conversations.Create(ctx, &create)
	if err != nil {
		return convcontract.Conversation{}, fmt.Errorf("create conversation: %w", err)
	}
	return conv, nil
}

// DispatchTurn writes the running turn's command (payload fixed now) and pushes the sandbox's
// pending commands (docs/domains/cloud-agent-design.md 7.1). Runs from outbox conversation.dispatch_turn.
func (f *Flows) DispatchTurn(ctx context.Context, conversationID, turnID string) error {
	sandboxID, err := f.Conversations.CreateTurnCommand(ctx, conversationID, turnID)
	if err != nil {
		return fmt.Errorf("create turn command: %w", err)
	}
	if sandboxID == "" {
		return nil
	}
	return f.DeliverCommands(ctx, sandboxID)
}

// DeliverCommands wakes the sandbox and pushes its pending commands, marking the ones it stored as
// delivered (C22). Push is best effort: an error retries through the outbox, and the sandbox's
// fallback pull covers the rest.
func (f *Flows) DeliverCommands(ctx context.Context, sandboxID string) error {
	cmds, err := f.Conversations.ListPendingCommands(ctx, sandboxID, 0)
	if err != nil {
		return fmt.Errorf("list pending commands: %w", err)
	}
	if len(cmds) == 0 {
		return nil
	}
	if _, err := f.Sandboxes.EnsureAwake(ctx, sandboxID); err != nil {
		return fmt.Errorf("ensure sandbox awake: %w", err)
	}
	out := make([]sbcontract.Command, 0, len(cmds))
	for i := range cmds {
		c := &cmds[i]
		out = append(out, sbcontract.Command{
			ID:              c.ID,
			ConversationID:  c.ConversationID,
			Seq:             c.Seq,
			Kind:            c.Kind,
			TurnID:          c.TurnID,
			NativeSessionID: c.NativeSessionID,
			Payload:         c.Payload,
		})
	}
	stored, err := f.Sandboxes.DeliverCommands(ctx, sandboxID, out)
	if err != nil {
		return fmt.Errorf("push commands to sandbox: %w", err)
	}
	if err := f.Conversations.MarkCommandsDelivered(ctx, sandboxID, stored); err != nil {
		return fmt.Errorf("mark pushed commands delivered: %w", err)
	}
	return nil
}
