import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ConversationMessageProps {
  label: string;
  variant?: 'bubble' | 'text';
  compact?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  attachments?: ReactNode;
}

export const ConversationMessage = memo(function ConversationMessage({
  label,
  variant = 'text',
  compact,
  children,
  footer,
  attachments,
}: ConversationMessageProps) {
  const bubble = variant === 'bubble';
  return (
    <article
      data-slot="conversation-message"
      data-variant={variant}
      aria-label={label}
      className={cn(
        'baton-conversation group/message relative grid min-w-0',
        bubble &&
          'justify-items-end [&>[data-slot=conversation-message-footer]]:absolute [&>[data-slot=conversation-message-footer]]:end-0 [&>[data-slot=conversation-message-footer]]:top-full',
      )}
    >
      {attachments}
      {bubble ? (
        <div
          className={cn(
            'grid max-w-[85%] min-w-0 gap-1.5 rounded-(--baton-radius-conversation) bg-message ps-3.5 pe-14.5 text-foreground has-[blockquote]:pe-12',
            compact ? 'ps-3 pe-4.75 py-2 @xl:py-1.5 text-stream-label' : 'py-2 text-conversation',
            'leading-5',
          )}
        >
          {children}
        </div>
      ) : (
        children
      )}
      {footer}
    </article>
  );
});
