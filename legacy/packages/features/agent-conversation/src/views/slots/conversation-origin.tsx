import { useService } from '@batonai/bedrock/di/react';
import type { SessionSlotProps } from '@batonai/session-base/views';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { ConversationOrigin as Origin } from '@batonai/ui/components';
import { GitFork, MessageSquare } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationTitle } from '../conversation-presentation';
import { conversationMessages } from '../i18n';
export const ConversationOrigin = observer(function ConversationOrigin({
  sessionKey,
  onOpenConversation,
}: SessionSlotProps) {
  const id = sessionKey.slice('conversation:'.length);
  const service = useService(IAgentConversationService);
  const t = useTranslator(conversationMessages);
  const summary = service.list.summaries.get(id) ?? service.conversation(id)?.summary;
  const source = summary?.side?.sourceConversationId ?? summary?.fork?.sourceConversationId;
  const open = usePersistCallback(() => {
    if (source) {
      onOpenConversation?.(source);
    }
  });
  return source ? (
    <Origin
      icon={summary?.side ? <MessageSquare /> : <GitFork />}
      label={t(summary?.side ? 'originSide' : 'originFork')}
      title={conversationTitle(service.list.summaries.get(source)?.title)}
      onOpen={onOpenConversation ? open : undefined}
    />
  ) : null;
});
