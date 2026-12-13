// Package downstream adapts sibling module contracts for modules/agent.
package downstream

import (
	"context"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
	memorycontract "github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

// MemoryACL adapts modules/memory/contract.SessionService to biz/session.MemoryContext,
// enforcing the preset-agent attachment rules from docs/memory-design.md §5.2.
type MemoryACL struct {
	memory memorycontract.SessionService
	logger *slog.Logger
}

var _ bizsession.MemoryContext = (*MemoryACL)(nil)

// NewMemoryACL constructs a MemoryACL.
func NewMemoryACL(memory memorycontract.SessionService, logger *slog.Logger) *MemoryACL {
	if logger == nil {
		logger = slog.Default()
	}
	return &MemoryACL{memory: memory, logger: logger.With("module", "agent")}
}

// PrepareTurn attaches memory stores according to the agent session source (§5.2):
//   - IM group chat (SourceIMGroup): agent only (M14)
//   - Direct chat, delegation, IM DM: agent + repository (when GitHub remote exists) + user
func (a *MemoryACL) PrepareTurn(
	ctx context.Context,
	runtimeSessionID, agentID, source, cwd string,
	first bool,
) bizsession.MemoryTurn {
	if a.memory == nil {
		return bizsession.MemoryTurn{}
	}
	mounts := []memorycontract.MountRequest{
		{OwnerKind: memorycontract.OwnerAgent, OwnerID: agentID},
	}
	if source != contract.SourceIMGroup {
		mounts = append(mounts,
			memorycontract.MountRequest{OwnerKind: memorycontract.OwnerRepository},
			memorycontract.MountRequest{OwnerKind: memorycontract.OwnerUser},
		)
	}
	out, err := a.memory.PrepareTurn(ctx, &memorycontract.PrepareTurnInput{
		SessionID: runtimeSessionID,
		Source:    memorySourceLabel(source),
		Cwd:       cwd,
		Mounts:    mounts,
		FirstTurn: first,
	})
	if err != nil {
		a.logger.WarnContext(ctx, "prepare agent memory turn", "session_id", runtimeSessionID, "agent_id", agentID, "error", err)
		return bizsession.MemoryTurn{}
	}
	return bizsession.MemoryTurn{
		Attached:     out.Attached,
		Instructions: out.Instructions,
		Reminder:     out.Reminder,
		WritableDirs: out.WritableDirs,
		Commit:       out.Commit,
	}
}

// DeleteSession cleans up per-session memory state when an agent session is deleted.
func (a *MemoryACL) DeleteSession(ctx context.Context, runtimeSessionID string) {
	if a.memory == nil {
		return
	}
	a.memory.DeleteSession(ctx, runtimeSessionID)
}

func memorySourceLabel(source string) string {
	switch source {
	case contract.SourceDelegation:
		return "agent_delegation"
	case contract.SourceIM:
		return "agent_im_dm"
	case contract.SourceIMGroup:
		return "agent_im_group"
	default:
		return "agent_chat"
	}
}
