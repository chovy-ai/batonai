import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationMessageActions } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { formatMessageTimestamp, formatTurnDuration } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

export const ConversationReplyFooter = observer(function ConversationReplyFooter({
  conversationId,
  turnId,
  itemId,
  children,
}: {
  readonly conversationId: string;
  readonly turnId: string;
  readonly itemId: string;
  readonly children?: ReactNode;
}) {
  const t = useTranslator(conversationMessages);
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const turn = conversation?.turns.get(turnId)?.turn;
  const item = conversation?.items.get(itemId);
  const meta = [
    turn?.usage && t('replyTokenCount', { count: turn.usage.outputTokens }),
    formatTurnDuration(turn?.startedAt, turn?.completedAt),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <ConversationMessageActions
      copyText={item?.text}
      copyLabel={t('copyReply')}
      timestamp={turn?.completedAt}
      timestampLabel={formatMessageTimestamp(turn?.completedAt)}
      meta={meta}
    >
      {children}
    </ConversationMessageActions>
  );
});
