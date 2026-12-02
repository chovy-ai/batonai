import { SessionQueueItem, type SessionQueueItemProps } from '@batonai/session-base/views';
import { observer } from 'mobx-react-lite';
import { useConversationCapabilities } from '../conversation-capabilities-context';
export const ConversationQueueItem = observer(function ConversationQueueItem(
  props: SessionQueueItemProps,
) {
  const { sideConversationEntries } = useConversationCapabilities();
  return <SessionQueueItem {...props} sideEntries={sideConversationEntries} />;
});
