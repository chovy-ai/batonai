import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Button, ConversationMessage, Spinner } from '@batonai/ui/components';
import { CircleAlert, RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface ConversationPendingMessagesProps {
  readonly conversationId: string;
}

export const ConversationPendingMessages = observer(function ConversationPendingMessages({
  conversationId,
}: ConversationPendingMessagesProps) {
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
    <div className="grid gap-2">
      {[...conversation.pending.values()].map((pending) => (
        <div key={pending.key} className={pending.status === 'sending' ? 'opacity-75' : undefined}>
          <ConversationMessage
            label="你的消息"
            variant="bubble"
            footer={
              <div className="flex items-center justify-end gap-2 text-caption text-muted-foreground">
                {pending.status === 'failed' ? (
                  <>
                    <span role="alert" className="flex items-center gap-1 text-destructive">
                      <CircleAlert size={13} aria-hidden="true" className="shrink-0" />
                      <span>{pending.error?.message || '发送失败'}</span>
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      data-message-key={pending.key}
                      onClick={retry}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      重试
                    </Button>
                  </>
                ) : pending.status === 'uncertain' ? (
                  <>
                    <span role="status">发送状态待确认 · {pending.error?.message}</span>
                    {pending.submitOnly && (
                      <Button
                        size="xs"
                        variant="ghost"
                        data-message-key={pending.key}
                        onClick={retry}
                      >
                        核对并继续发送
                      </Button>
                    )}
                  </>
                ) : (
                  <span role="status" className="flex items-center gap-1">
                    <Spinner size="sm" />
                    发送中…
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
