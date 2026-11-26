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
      className={cn('group/message grid min-w-0 gap-1', bubble && 'justify-items-end')}
    >
      {bubble ? (
        <div className="grid max-w-[85%] min-w-0 gap-1.5 rounded-xl bg-message px-3 py-2 text-conversation text-foreground">
          {children}
        </div>
      ) : (
        children
      )}
      {footer}
    </article>
  );
});
