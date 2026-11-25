// Package downstream adapts cross-module contracts consumed by modules/project.
package downstream

import (
	"context"
	"errors"
	"fmt"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/biz/project"
)

// AgentACL validates agent lead references through modules/agent/contract.
type AgentACL struct {
	definitions agentcontract.DefinitionService
}

var _ bizproject.AgentLookup = (*AgentACL)(nil)

// NewAgentACL constructs an AgentLookup backed by DefinitionService.
func NewAgentACL(definitions agentcontract.DefinitionService) *AgentACL {
	return &AgentACL{definitions: definitions}
}

// VerifyActiveAgent checks that agentID exists and is not archived.
func (a *AgentACL) VerifyActiveAgent(ctx context.Context, agentID string) error {
	if a.definitions == nil {
		return contract.ErrProjectLeadUnavailable
	}
	item, err := a.definitions.GetAgent(ctx, agentID)
	if err != nil {
		if errors.Is(err, agentcontract.ErrAgentNotFound) || errors.Is(err, agentcontract.ErrAgentArchived) {
			return contract.ErrProjectLeadUnavailable
		}
		return fmt.Errorf("lookup lead agent %s: %w", agentID, err)
	}
	if item.ArchivedAt != nil {
		return contract.ErrProjectLeadUnavailable
	}
	return nil
}
