import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationMessage,
  ConversationMessageActions,
  ConversationMessageText,
  ConversationNotice,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationAttachment } from './conversation-attachment';

interface ConversationUserMessageProps {
  readonly conversationId: string;
  readonly messageId: string;
  readonly onOpenConversation?: (id: string) => void;
}

function splitLeadingQuote(text: string): { readonly quote?: string; readonly body: string } {
  if (!text.startsWith('> ')) {
    return { body: text };
  }
  const lines = text.split('\n');
  const quoted: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.startsWith('> ')) {
      quoted.push(line.slice(2));
      index += 1;
    } else if (line.trim() === '' && quoted.length > 0) {
      index += 1;
      break;
    } else {
      break;
    }
  }
  return {
    quote: quoted.join('\n').trim() || undefined,
    body: lines.slice(index).join('\n').trim(),
  };
}

export const ConversationUserMessage = observer(function ConversationUserMessage({
  conversationId,
  messageId,
  onOpenConversation,
}: ConversationUserMessageProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const message = conversation?.messages.get(messageId)?.message;
  const child = conversation?.delegationSources.get(messageId);
  const openChild = usePersistCallback(() => {
    if (child) {
      onOpenConversation?.(child);
    }
  });
  const openPath = usePersistCallback((path: string) => {
    service.previewWorkspaceFile(conversationId, path);
  });
  if (!message) {
    return null;
  }
  if (message.kind === 'delegation') {
    return (
      <ConversationNotice
        text={message.text}
        actionLabel={t('view')}
        onAction={child && onOpenConversation ? openChild : undefined}
      />
    );
  }
  const { quote, body } = splitLeadingQuote(message.text);
  return (
    <ConversationMessage
      label={t('yourMessage')}
      variant="bubble"
      compact={message.steered}
      attachments={
        message.files.length > 0 && (
          <div className="flex max-w-full flex-wrap justify-end gap-2">
            {message.files.map(({ fileId, name, mimeType }) => (
              <ConversationAttachment
                key={fileId}
                conversationId={conversationId}
                fileId={fileId}
                name={name}
                mimeType={mimeType}
              />
            ))}
          </div>
        )
      }
      footer={
        <ConversationMessageActions
          copyText={message.text}
          copyLabel={t('copyMessage')}
          timestamp={message.createdAt}
          align="end"
        />
      }
    >
      {quote && (
        <blockquote className="shadow-quote ps-2.5 text-stream-detail leading-4.5 text-muted-foreground whitespace-pre-wrap wrap-anywhere">
          {quote}
        </blockquote>
      )}
      <ConversationMessageText
        text={body}
        paths={message.paths}
        onOpenPath={openPath}
        prefix={
          message.steered && (
            <span className="me-2 rounded-sm bg-info px-1.5 py-0.5 font-mono text-stream-chip font-semibold text-info-foreground">
              {t('steered')}
            </span>
          )
        }
      />
    </ConversationMessage>
  );
});
