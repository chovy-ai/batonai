import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ConversationMessageProps {
  label: string;
  variant?: 'bubble' | 'text';
  children: ReactNode;
  footer?: ReactNode;
}

export const ConversationMessage = memo(function ConversationMessage({
  label,
  variant = 'text',
  children,
  footer,
}: ConversationMessageProps) {
  const bubble = variant === 'bubble';
  return (
    <article
      data-slot="conversation-message"
      data-variant={variant}
      aria-label={label}
      className={cn(
        'group/message relative grid min-w-0 gap-1',
        bubble &&
          'justify-items-end [&>[data-slot=conversation-message-footer]]:absolute [&>[data-slot=conversation-message-footer]]:end-0 [&>[data-slot=conversation-message-footer]]:top-full',
      )}
    >
      {bubble ? (
        <div className="grid max-w-[85%] min-w-0 gap-1.5 rounded-(--baton-radius-conversation) bg-message ps-3.5 pe-7.5 py-2 text-label/6 text-foreground">
          {children}
        </div>
      ) : (
        children
      )}
      {footer}
    </article>
  );
});
