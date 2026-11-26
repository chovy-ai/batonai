import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationMessage,
  ConversationMessageActions,
  ConversationNotice,
} from '@batonai/ui/components';
import { FileText } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { compactWorkdir } from '../conversation-presentation';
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
  const openPath = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const target = event.currentTarget.dataset.path;
    if (target) {
      service.previewWorkspaceFile(conversationId, target);
    }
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
        <blockquote className="mb-1.5 border-s-2 border-muted-foreground/45 ps-2.5 text-micro text-muted-foreground whitespace-pre-wrap wrap-anywhere">
          {quote}
        </blockquote>
      )}
      {body && <p className="whitespace-pre-wrap wrap-anywhere">{body}</p>}
      {(message.files.length > 0 || message.paths.length > 0) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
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
            <Button
              key={path}
              size="inline"
              variant="link"
              data-path={path}
              aria-label={t('previewFileAria', { path })}
              onClick={openPath}
            >
              <FileText size={12} aria-hidden="true" className="shrink-0" />
              <span className="max-w-72 truncate font-mono">{compactWorkdir(path)}</span>
            </Button>
          ))}
        </div>
      )}
    </ConversationMessage>
  );
});
