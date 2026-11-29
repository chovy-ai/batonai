import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  ConversationDelegationCard,
  conversationProviderIcons,
  formatTurnDuration as duration,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  delegationStatus,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';
import { providerName } from '../conversation-presentation';

interface ConversationDelegationEntryProps {
  readonly sessionKey: string;
  readonly itemId: string;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationDelegationEntry = observer(function ConversationDelegationEntry({
  sessionKey,
  itemId,
  onOpenConversation,
}: ConversationDelegationEntryProps) {
  const conversationId = sessionKey.slice('conversation:'.length);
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
      timestamp={
        item.data.elapsedMs === undefined
          ? undefined
          : duration(new Date(0).toISOString(), new Date(item.data.elapsedMs).toISOString())
      }
      status={delegationStatus(item.status, childSummary)}
      onOpen={child && onOpenConversation ? open : undefined}
    />
  );
});
