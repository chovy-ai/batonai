package agentconversationimpl

import (
	"context"
	"fmt"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ForkConversation creates an independent native conversation through a saved source turn.
func (s *Service) ForkConversation(ctx context.Context, input *biz.ForkInput) (biz.Conversation, error) {
	if input.SourceID == "" || input.RequestID == "" {
		return biz.Conversation{}, errs.ErrInvalidArgument
	}
	receipt, err := newRequestReceipt("fork:"+input.RequestID, input.ForkLineage)
	if err != nil {
		return biz.Conversation{}, err
	}
	if _, busy := s.forks.LoadOrStore(input.SourceID, struct{}{}); busy {
		return biz.Conversation{}, fmt.Errorf("source already forking: %w", agentrun.ErrForkFailed)
	}
	defer s.forks.Delete(input.SourceID)
	existing, found, err := s.createdConversation(ctx, s.queries(ctx), receipt)
	if err != nil || found {
		return existing, err
	}
	source, err := s.read(ctx, input.SourceID)
	if err != nil {
		return biz.Conversation{}, err
	}
	id, err := s.id()
	if err != nil {
		return biz.Conversation{}, err
	}
	title := "对话分叉"
	if source.Title != "" {
		title = preview(source.Title, 200) + " · 分叉"
	}
	var result biz.Conversation
	err = s.agents.Fork(ctx, &agentrun.ForkInput{
		Owner: agentrun.Owner{Kind: ownerKind, ID: id}, SourceID: source.SessionID, ThroughTurnID: input.SourceTurnID,
	}, func(ctx context.Context, fork *agentrun.ForkResult) error {
		origin := biz.ForkLineage{SourceID: source.ID, SourceTurnID: fork.SourceTurnID}
		var err error
		result, err = s.saveForkConversation(ctx, fork, receipt, origin, title)
		return err
	})
	if err != nil {
		return result, fmt.Errorf("fork conversation: %w", err)
	}
	return result, nil
}

func (s *Service) saveForkConversation(ctx context.Context, fork *agentrun.ForkResult, receipt requestReceipt, source biz.ForkLineage, title string) (biz.Conversation, error) {
	q := s.queries(ctx)
	id, now := fork.Session.Owner.ID, s.clock.Now().UnixMilli()
	if err := q.InsertForkConversation(ctx, db.InsertForkConversationParams{
		ID: id, SessionID: fork.Session.ID, Title: title, LastMessagePreview: preview(fork.LastPrompt, 160),
		CreatedAt: now, UpdatedAt: now,
		ForkSourceID: stringValue(source.SourceID), ForkSourceTurnID: stringValue(source.SourceTurnID),
	}); err != nil {
		return biz.Conversation{}, fmt.Errorf("persist fork conversation: %w", err)
	}
	if err := recordConversationCreation(ctx, q, id, receipt); err != nil {
		return biz.Conversation{}, err
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return biz.Conversation{}, err
	}
	tx := &change{ctx: ctx, q: q, row: row, now: now, summary: true, agents: s.agents}
	if err := s.commit(ctx, tx); err != nil {
		return biz.Conversation{}, err
	}
	return summary(&tx.row, &fork.Session), nil
}
