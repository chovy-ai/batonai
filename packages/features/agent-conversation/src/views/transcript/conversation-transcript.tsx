import { useService } from '@batonai/bedrock/di/react';
import { SessionTranscript, type SessionTranscriptProps } from '@batonai/session-base/views';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationDelegationEntry } from '../slots/conversation-delegation-entry';
import { ConversationFileChanges } from '../slots/conversation-file-changes';
import { ConversationOrigin } from '../slots/conversation-origin';
import { ConversationQueueItem } from '../slots/conversation-queue-item';
import { ConversationSessionReference } from '../slots/conversation-session-reference';
import { ConversationTurnActions } from '../slots/conversation-turn-actions';
import { ConversationTurnEnd } from '../slots/conversation-turn-end';

const slots = {
  history: ConversationOrigin,
  delegation: ConversationDelegationEntry,
  reference: ConversationSessionReference,
  fileChanges: ConversationFileChanges,
  turnActions: ConversationTurnActions,
  turnEnd: ConversationTurnEnd,
  queueItem: ConversationQueueItem,
};
export const ConversationTranscript = observer(function ConversationTranscript({
  conversationId,
  ...props
}: Omit<SessionTranscriptProps, 'sessionKey' | 'slots'> & { readonly conversationId: string }) {
  const service = useService(IAgentConversationService);
  const archived =
    service.list.summaries.get(conversationId)?.archived ??
    service.conversation(conversationId)?.summary?.archived;
  return (
    <SessionTranscript
      {...props}
      sessionKey={`conversation:${conversationId}`}
      slots={slots}
      readOnly={archived}
    />
  );
});
