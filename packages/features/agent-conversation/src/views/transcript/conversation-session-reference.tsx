import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { ConversationReferenceLink } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

export const ConversationSessionReference = observer(function ConversationSessionReference({
  conversationId,
  messageId,
  index,
  onOpenConversation,
}: {
  readonly conversationId: string;
  readonly messageId: string;
  readonly index: number;
  readonly onOpenConversation?: (id: string) => void;
}) {
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const message = conversation?.messages.get(messageId)?.message;
  const reference =
    message && conversation?.submissions.get(message.submissionId)?.item.references?.[index];
  const open = usePersistCallback(() => {
    if (reference) {
      onOpenConversation?.(reference.id);
    }
  });
  return reference ? (
    <ConversationReferenceLink kind="session" label={reference.label} onOpen={open} />
  ) : null;
});
