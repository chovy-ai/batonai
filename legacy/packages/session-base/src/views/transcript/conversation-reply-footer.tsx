import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { ConversationMessageActions } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { ReactNode } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { formatMessageTimestamp } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

export const ConversationReplyFooter = observer(function ConversationReplyFooter({
  sessionKey,
  turnId,
  itemId,
  children,
}: {
  readonly sessionKey: string;
  readonly turnId: string;
  readonly itemId: string;
  readonly children?: ReactNode;
}) {
  const t = useTranslator(conversationMessages);
  const conversation = useService(ISessionBaseService).session(sessionKey);
  const turn = conversation?.turns.get(turnId)?.turn;
  const item = conversation?.items.get(itemId);
  if (!item || item.status === 'in_progress') {
    return null;
  }
  return (
    <ConversationMessageActions
      copyText={item.text.trim() ? item.text : undefined}
      copyLabel={t('copyReply')}
      timestamp={turn?.completedAt}
      timestampLabel={formatMessageTimestamp(turn?.completedAt)}
    >
      {children}
    </ConversationMessageActions>
  );
});
