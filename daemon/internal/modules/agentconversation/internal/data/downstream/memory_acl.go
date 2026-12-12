// Package downstream adapts sibling module contracts for modules/agentconversation.
package downstream

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

// MemoryACL adapts modules/memory/contract.SessionService for generic worker and assistant conversations (§5.2).
type MemoryACL struct {
	memory memorycontract.SessionService
	logger *slog.Logger
}

var _ queue.MemoryContext = (*MemoryACL)(nil)

// NewMemoryACL constructs a MemoryACL for agentconversation.
func NewMemoryACL(memory memorycontract.SessionService, logger *slog.Logger) *MemoryACL {
	if logger == nil {
		logger = slog.Default()
	}
	return &MemoryACL{memory: memory, logger: logger.With("module", "agentconversation")}
}

// PrepareWorkerTurn attaches only the repository memory store for a generic worker child session (§5.2).
func (a *MemoryACL) PrepareWorkerTurn(ctx context.Context, sessionID, cwd string, first bool) queue.MemoryTurn {
	return a.prepare(ctx, sessionID, "worker", cwd, []memorycontract.MountRequest{
		{OwnerKind: memorycontract.OwnerRepository},
	}, first)
}

// PrepareAssistantTurn attaches only the user memory store for an assistant (router) conversation (§5.2).
func (a *MemoryACL) PrepareAssistantTurn(ctx context.Context, sessionID, cwd string, first bool) queue.MemoryTurn {
	return a.prepare(ctx, sessionID, "assistant", cwd, []memorycontract.MountRequest{
		{OwnerKind: memorycontract.OwnerUser},
	}, first)
}

// DeleteSession cleans up per-session memory state when a conversation is deleted.
func (a *MemoryACL) DeleteSession(ctx context.Context, sessionID string) {
	if a.memory == nil {
		return
	}
	a.memory.DeleteSession(ctx, sessionID)
}

func (a *MemoryACL) prepare(
	ctx context.Context,
	sessionID, source, cwd string,
	mounts []memorycontract.MountRequest,
	first bool,
) queue.MemoryTurn {
	if a.memory == nil {
		return queue.MemoryTurn{}
	}
	out, err := a.memory.PrepareTurn(ctx, &memorycontract.PrepareTurnInput{
		SessionID: sessionID,
		Source:    source,
		Cwd:       cwd,
		Mounts:    mounts,
		FirstTurn: first,
	})
	if err != nil {
		a.logger.WarnContext(ctx, "prepare conversation memory turn", "session_id", sessionID, "source", source, "error", err)
		return queue.MemoryTurn{}
	}
	return queue.MemoryTurn{
		Attached:     out.Attached,
		Instructions: out.Instructions,
		Reminder:     out.Reminder,
		WritableDirs: out.WritableDirs,
		Commit:       out.Commit,
	}
}
