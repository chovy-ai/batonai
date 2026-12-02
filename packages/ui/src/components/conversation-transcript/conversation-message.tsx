import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ConversationMessageProps {
  label: string;
  variant?: 'bubble' | 'text';
  compact?: boolean;
  sending?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  attachments?: ReactNode;
  references?: ReactNode;
}

export const ConversationMessage = memo(function ConversationMessage({
  label,
  variant = 'text',
  compact,
  sending,
  children,
  footer,
  attachments,
  references,
}: ConversationMessageProps) {
  const bubble = variant === 'bubble';
  return (
    <article
      data-slot="conversation-message"
      data-variant={variant}
      aria-label={label}
      className={cn(
        'baton-conversation group/message relative grid min-w-0',
        attachments && 'gap-2',
        bubble &&
          'justify-items-end [&>[data-slot=conversation-message-footer]]:absolute [&>[data-slot=conversation-message-footer]]:end-0 [&>[data-slot=conversation-message-footer]]:top-full',
      )}
    >
      {attachments}
      {bubble && (children || references) ? (
        <div
          className={cn(
            'grid w-[calc-size(max-content,round(nearest,size,1px))] max-w-[85%] min-w-0 gap-1.5 rounded-(--baton-radius-conversation) bg-message px-3.5 text-body text-foreground sm:max-w-[80%]',
            compact ? 'rounded-(--baton-radius-sent-message) py-[9.5px]' : 'py-2',
            (compact || sending) && 'w-[calc-size(max-content,round(up,size,1px))]',
            sending && 'bg-message/72 [&>p]:opacity-75',
            references && 'gap-2 px-4 pt-2.75 pb-2.25',
            'leading-5 [&>p]:w-[calc(100%_+_0.5px)] [&>p]:-translate-y-[0.2px]',
          )}
        >
          {typeof children === 'string' || typeof children === 'number' ? (
            <p>{children}</p>
          ) : (
            children
          )}
          {references && (
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">{references}</div>
          )}
        </div>
      ) : (
        children
      )}
      {footer}
    </article>
  );
});
