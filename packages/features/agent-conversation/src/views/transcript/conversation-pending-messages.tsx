import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, ConversationMessage, Spinner } from '@batonai/ui/components';
import { CircleAlert, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { conversationMessages } from '../i18n';

interface ConversationPendingMessagesProps {
  readonly conversationId: string;
}

export const ConversationPendingMessages = observer(function ConversationPendingMessages({
  conversationId,
}: ConversationPendingMessagesProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const conversation = service.conversation(conversationId);
  const retry = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const pendingKey = event.currentTarget.dataset.messageKey;
    if (pendingKey) {
      service.resend(conversationId, { pendingKey });
    }
  });
  if (!conversation) {
    return null;
  }
  return (
    <div
      data-slot="conversation-pending-messages"
      className="baton-conversation grid gap-2 [&_[data-variant=bubble]>div:first-child]:w-99 [&_[data-variant=bubble]>div:first-child]:px-3 [&_[data-variant=bubble]>div:first-child]:py-1 [&_[data-variant=bubble]>div:first-child]:text-caption [&_[data-variant=bubble]>div:first-child]:leading-5 [&_[data-variant=bubble]>div:first-child]:rounded-(--baton-radius-compact-message)"
    >
      {[...conversation.pending.values()].map((pending) => (
        <div
          key={pending.key}
          className={
            pending.status === 'sending'
              ? '[&_[data-variant=bubble]>div:first-child]:opacity-75'
              : undefined
          }
        >
          <ConversationMessage
            label={t('yourMessage')}
            variant="bubble"
            footer={
              <div className="flex justify-end h-5 items-end gap-3 text-interaction text-muted-foreground [&>button]:h-4 [&>button]:px-0 [&>button]:text-interaction [&>button]:font-semibold [&>button]:gap-1">
                {pending.status === 'failed' ? (
                  <>
                    <span role="alert" className="flex items-center gap-1.25 text-destructive">
                      <CircleAlert size={14} aria-hidden="true" className="size-3.5 shrink-0" />
                      <span>{pending.error?.message || t('sendFailed')}</span>
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      data-message-key={pending.key}
                      onClick={retry}
                    >
                      <RotateCcw size={14} className="size-3.5" aria-hidden="true" />
                      {t('retry')}
                    </Button>
                  </>
                ) : pending.status === 'uncertain' ? (
                  <>
                    <span role="status" className="text-warning-foreground">
                      {t('uncertainSendPrefix', { message: pending.error?.message ?? '' })}
                    </span>
                    {pending.submitOnly && (
                      <Button
                        size="xs"
                        variant="ghost"
                        data-message-key={pending.key}
                        onClick={retry}
                      >
                        {t('verifyAndContinueSend')}
                      </Button>
                    )}
                  </>
                ) : (
                  <span role="status" className="flex items-center gap-1.25">
                    <span className="inline-flex text-accent-subtle">
                      <Spinner size="sm" />
                    </span>
                    {t('sending')}
                  </span>
                )}
              </div>
            }
          >
            {pending.content.text && (
              <p className="whitespace-pre-wrap wrap-anywhere">{pending.content.text}</p>
            )}
            {pending.content.files.map(({ fileId, name }) => (
              <p key={fileId} className="wrap-anywhere text-caption text-link">
                {name}
              </p>
            ))}
            {pending.content.paths.map(({ path }) => (
              <p key={path} className="wrap-anywhere font-mono text-caption text-link">
                {path}
              </p>
            ))}
          </ConversationMessage>
        </div>
      ))}
    </div>
  );
});
