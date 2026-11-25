import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationDelegationCard, conversationProviderIcons } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  delegationStatus,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp, providerName } from '../conversation-presentation';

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
  const childSummary = child ? service.list.summaries.get(child) : undefined;
  const open = usePersistCallback(() => {
    if (child) {
      onOpenConversation?.(child);
    }
  });
  if (!item) {
    return null;
  }
  const rawProvider = item.data.provider ?? childSummary?.provider ?? '';
  const icon =
    rawProvider === 'claude' || rawProvider === 'codex' || rawProvider === 'antigravity'
      ? conversationProviderIcons[rawProvider]
      : undefined;
  return (
    <ConversationDelegationCard
      title={item.text}
      provider={providerName(rawProvider)}
      icon={icon}
      summary={childSummary?.lastMessagePreview}
      timestamp={formatMessageTimestamp(childSummary?.updatedAt)}
      status={delegationStatus(item.status, childSummary)}
      onOpen={child && onOpenConversation ? open : undefined}
    />
  );
});
