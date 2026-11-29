import { useService } from '@batonai/bedrock/di/react';
import type { SessionTurnSlotProps } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import {
  type CompletionPosition,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';
import { useCompletionVisibility } from './use-completion-visibility';
export const ConversationTurnEnd = observer(function ConversationTurnEnd({
  sessionKey,
  turnId,
  children,
}: SessionTurnSlotProps) {
  const id = sessionKey.slice('conversation:'.length);
  const service = useService(IAgentConversationService);
  const summary = service.list.summaries.get(id);
  const position = summary?.completion;
  const unread = position?.turnId === turnId && position.seq > (summary?.readCompletionSeq ?? 0);
  const acknowledge = usePersistCallback((shown: CompletionPosition) =>
    service.completionShown(id, shown),
  );
  const turn = service.conversation(id)?.turns.get(turnId);
  const ref = useCompletionVisibility(
    unread && turn?.turn.status === 'completed' ? position : undefined,
    acknowledge,
  );
  return <div ref={unread ? ref : undefined}>{children}</div>;
});
