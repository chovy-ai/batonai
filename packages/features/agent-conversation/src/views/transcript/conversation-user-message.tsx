import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationMessage,
  ConversationMessageActions,
  ConversationMessageText,
  ConversationNotice,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  IAgentConversationService,
  sentAttachmentKind,
} from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';
import { ConversationSentMedia } from './conversation-sent-media';
import { ConversationSessionReference } from './conversation-session-reference';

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
  const media = message.files.filter((file) => sentAttachmentKind(file) !== 'file');
  const files = message.files.filter((file) => sentAttachmentKind(file) === 'file');
  const references = conversation?.submissions.get(message.submissionId)?.item.references ?? [];
  return (
    <ConversationMessage
      label={t('yourMessage')}
      variant="bubble"
      compact={message.steered}
      attachments={
        media.length > 0 && (
          <div className="flex max-w-full flex-wrap justify-end gap-2">
            {media.map(({ fileId }) => (
              <ConversationSentMedia
                key={fileId}
                conversationId={conversationId}
                fileId={fileId}
                messageId={messageId}
              />
            ))}
          </div>
        )
      }
      references={
        (files.length > 0 || references.length > 0) && (
          <>
            {files.map((file) => (
              <ConversationSentMedia
                key={file.fileId}
                fileId={file.fileId}
                messageId={messageId}
                conversationId={conversationId}
              />
            ))}
            {references.map((reference, index) => (
              <ConversationSessionReference
                key={`${reference.id}:${reference.offset}`}
                conversationId={conversationId}
                messageId={messageId}
                index={index}
                onOpenConversation={onOpenConversation}
              />
            ))}
          </>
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
            <span className="inline-flex h-5.25 shrink-0 items-center rounded-(--baton-radius-thumbnail) bg-accent-surface px-1.75 font-mono text-stream-timestamp font-semibold text-accent-subtle stream-steered-label">
              {t('steered')}
            </span>
          )
        }
      />
    </ConversationMessage>
  );
});
