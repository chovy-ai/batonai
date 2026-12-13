// Package downstream adapts agent and agentconversation contracts for the memory module.
package downstream

import (
	"context"
	"fmt"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/memory"
)

// AgentACL checks agent definition existence and archival state for memory operations.
type AgentACL struct {
	definitions agentcontract.DefinitionService
}

var _ bizmemory.AgentAccess = (*AgentACL)(nil)

// NewAgentACL constructs an AgentACL backed by agent.DefinitionService.
func NewAgentACL(definitions agentcontract.DefinitionService) *AgentACL {
	return &AgentACL{definitions: definitions}
}

// CheckAccess verifies that agentID exists and (when write is true) is not archived.
func (a *AgentACL) CheckAccess(ctx context.Context, agentID string, write bool) error {
	def, err := a.definitions.GetAgent(ctx, agentID)
	if err != nil {
		return fmt.Errorf("read agent definition %q: %w", agentID, err)
	}
	if write && def.ArchivedAt != nil {
		return agentcontract.ErrAgentArchived
	}
	return nil
}
