package agentconversationimpl

import (
	"context"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
)

// ListResources resolves a conversation and reads resources from its own session.
func (s *Service) ListResources(ctx context.Context, id string, before int64, limit int32) (biz.ResourcePage, error) {
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.ResourcePage{}, err
	}
	page, err := s.agents.ListResources(ctx, row.SessionID, before, limit)
	if err != nil {
		return page, fmt.Errorf("list conversation resources: %w", err)
	}
	return page, nil
}

// ReadChange retrieves only the specific historical revision owned by the conversation.
func (s *Service) ReadChange(ctx context.Context, id string, seq int64, index int32) (biz.WorkspaceChange, error) {
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.WorkspaceChange{}, err
	}
	change, err := s.agents.ReadChange(ctx, row.SessionID, seq, index)
	if err != nil {
		return change, fmt.Errorf("read conversation change: %w", err)
	}
	return change, nil
}
