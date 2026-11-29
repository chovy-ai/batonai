import { useService } from '@batonai/bedrock/di/react';
import { SessionQueueItem, type SessionQueueItemProps } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { useConversationCapabilities } from '../conversation-capabilities-context';
export const ConversationQueueItem = observer(function ConversationQueueItem(
  props: SessionQueueItemProps,
) {
  const id = props.sessionKey.slice('conversation:'.length);
  const service = useService(IAgentConversationService);
  const composer = service.composer(id);
  const { sideConversationEntries } = useConversationCapabilities();
  const cancel = usePersistCallback(() => service.cancelQueuedEdit(id));
  return (
    <SessionQueueItem
      {...props}
      editing={composer.queueEdit?.submissionId === props.id}
      locked={Boolean(composer.queueEdit)}
      saving={composer.savingQueueEdit}
      sideEntries={sideConversationEntries}
      onCancel={cancel}
    />
  );
});
