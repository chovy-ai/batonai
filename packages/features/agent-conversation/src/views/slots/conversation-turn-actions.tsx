import { useService } from '@batonai/bedrock/di/react';
import type { SessionTurnSlotProps } from '@batonai/session-base/views';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationForkAction } from '../detail/conversation-fork-action';
export const ConversationTurnActions = observer(function ConversationTurnActions({
  sessionKey,
  turnId,
  onOpenConversation,
}: SessionTurnSlotProps) {
  const id = sessionKey.slice('conversation:'.length);
  const service = useService(IAgentConversationService);
  const turn = service.conversation(id)?.turns.get(turnId);
  return onOpenConversation && turn?.turn.status === 'completed' ? (
    <ConversationForkAction conversationId={id} turnId={turnId} onOpen={onOpenConversation} />
  ) : null;
});
