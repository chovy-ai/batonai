import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import {
  ConversationMessage,
  ConversationMessageActions,
  ConversationNotice,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { ConversationAttachment } from './conversation-attachment';
import { ConversationMessageMarkdown } from './conversation-message-markdown';

interface ConversationUserMessageProps {
  readonly conversationId: string;
  readonly messageId: string;
  readonly onOpenConversation?: (id: string) => void;
}

export const ConversationUserMessage = observer(function ConversationUserMessage({
  conversationId,
  messageId,
  onOpenConversation,
}: ConversationUserMessageProps) {
  const conversation = useService(IAgentConversationService).conversation(conversationId);
  const message = conversation?.messages.get(messageId)?.message;
  const child = conversation?.delegationSources.get(messageId);
  const openChild = usePersistCallback(() => {
    if (child) {
      onOpenConversation?.(child);
    }
  });
  if (!message) {
    return null;
  }
  if (message.kind === 'delegation') {
    return (
      <ConversationNotice
        text={message.text}
        actionLabel="查看"
        onAction={child && onOpenConversation ? openChild : undefined}
      />
    );
  }
  return (
    <ConversationMessage
      label="你的消息"
      variant="bubble"
      footer={
        <ConversationMessageActions
          copyText={message.text}
          copyLabel="复制消息"
          timestamp={message.createdAt}
          align="end"
        />
      }
    >
      {message.text.startsWith('> ') ? (
        <ConversationMessageMarkdown text={message.text} conversationId={conversationId} />
      ) : (
        message.text && <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
      )}
      {message.files.map(({ fileId, name, mimeType }) => (
        <ConversationAttachment
          key={fileId}
          conversationId={conversationId}
          fileId={fileId}
          name={name}
          mimeType={mimeType}
        />
      ))}
      {message.paths.map(({ path }) => (
        <p className="wrap-anywhere" key={path}>
          {path}
        </p>
      ))}
    </ConversationMessage>
  );
});
