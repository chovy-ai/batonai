import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ClampedContent,
  ConversationMarkdown,
  ConversationMessage,
  ConversationMessageActions,
  ConversationMessageText,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISessionBaseService, sentAttachmentKind } from '../../session-base/session-base.interface';
import { formatMessageTimestamp } from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import { ConversationSentMedia } from './conversation-sent-media';

interface ConversationUserMessageProps {
  readonly sessionKey: string;
  readonly messageId: string;
  readonly revealBody?: boolean;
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
  sessionKey,
  messageId,
  revealBody,
  onOpenConversation,
}: ConversationUserMessageProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(ISessionBaseService);
  const conversation = service.session(sessionKey);
  const ConversationSessionReference = service.slots(sessionKey).reference;
  const message = conversation?.messages.get(messageId)?.message;
  const openPath = usePersistCallback((path: string) => {
    void service.openResource(sessionKey, path, 'path');
  });
  if (!message || message.kind === 'delegation') {
    return null;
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
                sessionKey={sessionKey}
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
                sessionKey={sessionKey}
              />
            ))}
            {ConversationSessionReference &&
              references.map((reference, index) => (
                <ConversationSessionReference
                  key={`${reference.id}:${reference.offset}`}
                  sessionKey={sessionKey}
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
          timestampLabel={formatMessageTimestamp(message.createdAt)}
          align="end"
        />
      }
    >
      {(quote || body || message.paths.length > 0 || message.steered) && (
        <ClampedContent height="message" expandLabel={t('expandMessage')} reveal={revealBody}>
          <div data-conversation-find-body={messageId}>
            {quote && (
              <blockquote className="mb-1.5 shadow-quote ps-2.5 text-stream-detail leading-4.5 text-muted-foreground whitespace-pre-wrap wrap-anywhere">
                {quote}
              </blockquote>
            )}
            {message.steered && (
              <span className="inline-flex h-5.25 shrink-0 items-center rounded-(--baton-radius-thumbnail) bg-accent-surface px-1.75 font-mono text-stream-timestamp font-semibold text-accent-subtle stream-steered-label">
                {t('steered')}
              </span>
            )}
            {message.paths.length > 0 ? (
              <ConversationMessageText text={body} paths={message.paths} onOpenPath={openPath} />
            ) : (
              body && <ConversationMarkdown text={body} appearance="prompt" />
            )}
          </div>
        </ClampedContent>
      )}
    </ConversationMessage>
  );
});
