package queue

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// prepareTurn reads conversation-owned context using the supplied current session.
// It never writes storage or calls the provider; queue dispatch applies settings separately.
func (q *SubmissionQueue) prepareTurn(ctx context.Context, row *conversation.Record, session *conversation.RuntimeSession, item *contract.SubmitItem) (RuntimeSendInput, error) {
	input := RuntimeSendInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, Kind: item.Kind,
		ObserveWorkspace: true, Launch: conversation.LaunchFor(row, session),
	}
	var err error
	input.ReferencePrefix, err = conversation.SideReferencePrefix(row)
	if err != nil {
		return RuntimeSendInput{}, fmt.Errorf("build side reference prefix: %w", err)
	}
	input.PromptPrefix, err = q.conv.ReferencePrefix(ctx, item.References)
	if err != nil {
		return RuntimeSendInput{}, fmt.Errorf("build conversation reference prefix: %w", err)
	}
	if item.Kind == contract.KindDelegation && q.waker != nil {
		input.Context, err = q.waker.WakeContext(ctx, item.ChildConversationID)
		if err != nil {
			return RuntimeSendInput{}, fmt.Errorf("read delegation result: %w", err)
		}
	}
	return input, nil
}
