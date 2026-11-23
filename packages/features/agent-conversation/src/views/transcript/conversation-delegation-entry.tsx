import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationDelegationCard } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  delegationStatus,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';
import { providerName } from '../conversation-presentation';

interface ConversationDelegationEntryProps {
  readonly conversationId: string;
  readonly itemId: string;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationDelegationEntry = observer(function ConversationDelegationEntry({
  conversationId,
  itemId,
  onOpenConversation,
}: ConversationDelegationEntryProps) {
  const service = useService(IAgentConversationService);
  const item = service.conversation(conversationId)?.items.get(itemId);
  const child = item?.data.owner?.id;
  const open = usePersistCallback(() => {
    if (child) {
      onOpenConversation?.(child);
    }
  });
  if (!item) {
    return null;
  }
  return (
    <ConversationDelegationCard
      title={item.text}
      provider={providerName(item.data.provider ?? '')}
      status={delegationStatus(item.status, child ? service.list.summaries.get(child) : undefined)}
      onOpen={child && onOpenConversation ? open : undefined}
    />
  );
});
