package agentconversationimpl

import (
	"context"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ReadUsage reads account limits for the local provider and optionally one conversation's context.
func (s *Service) ReadUsage(ctx context.Context, provider biz.Provider, id string, force bool) (biz.ProviderUsage, error) {
	if !validProvider(provider) {
		return biz.ProviderUsage{}, errs.ErrInvalidArgument
	}
	var sessionID string
	if id != "" {
		row, err := s.read(ctx, id)
		if err != nil {
			return biz.ProviderUsage{}, err
		}
		sessionID = row.SessionID
	}
	result, err := s.agents.ReadUsage(ctx, provider, sessionID, force)
	if err != nil {
		return result, fmt.Errorf("read conversation usage: %w", err)
	}
	return result, nil
}
