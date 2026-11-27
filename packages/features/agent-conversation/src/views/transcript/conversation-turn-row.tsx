import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  ConversationMessage,
  ConversationMessageActions,
  ConversationWorkTimeline,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import {
  IAgentConversationService,
  type TurnRow,
} from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp } from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { ConversationInteraction } from '../interaction/conversation-interaction';
import { ConversationDelegationEntry } from './conversation-delegation-entry';
import { ConversationMessageMarkdown } from './conversation-message-markdown';
import { ConversationToolEntry } from './conversation-tool-entry';
import { ConversationUserMessage } from './conversation-user-message';

interface ConversationTurnRowProps {
  readonly conversationId: string;
  readonly row: TurnRow;
  readonly finalItemId?: string;
  readonly completedAt?: string;
  readonly workOpen: boolean;
  readonly forkAction: ReactNode;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationTurnRow = observer(function ConversationTurnRow({
  conversationId,
  row,
  finalItemId,
  completedAt,
  workOpen,
  forkAction,
  onOpenConversation,
}: ConversationTurnRowProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);

  if (row.type === 'user_message') {
    return (
      <ConversationUserMessage
        conversationId={conversationId}
        messageId={row.id}
        onOpenConversation={onOpenConversation}
      />
    );
  }
  if (row.type === 'delegation') {
    return (
      <ConversationDelegationEntry
        compact={!workOpen}
        conversationId={conversationId}
        itemId={row.id}
        onOpenConversation={onOpenConversation}
      />
    );
  }
  if (row.type === 'interaction') {
    return <ConversationInteraction conversationId={conversationId} interactionId={row.id} />;
  }
  if (row.type === 'compaction') {
    return <ConversationToolEntry conversationId={conversationId} itemId={row.id} />;
  }
  if (row.type === 'tool_group') {
    return (
      <ConversationWorkTimeline density="compact">
        {row.ids.map((id) => (
          <ConversationToolEntry key={id} conversationId={conversationId} itemId={id} />
        ))}
      </ConversationWorkTimeline>
    );
  }
  const item = conversation?.items.get(row.id);
  if (item?.kind === 'reasoning') {
    return <ConversationToolEntry conversationId={conversationId} itemId={row.id} />;
  }
  return (
    <ConversationMessage
      label={t('agentReply')}
      footer={
        row.id === finalItemId && (
          <ConversationMessageActions
            copyText={item?.text}
            copyLabel={t('copyReply')}
            timestamp={completedAt}
            timestampLabel={formatMessageTimestamp(completedAt)}
          >
            {forkAction}
          </ConversationMessageActions>
        )
      }
    >
      {(workOpen || row.id !== finalItemId) &&
        row.reasoningIds.map((id) => (
          <ConversationToolEntry key={id} conversationId={conversationId} itemId={id} />
        ))}
      {item?.text && (
        <ConversationMessageMarkdown text={item.text} conversationId={conversationId} />
      )}
    </ConversationMessage>
  );
});
