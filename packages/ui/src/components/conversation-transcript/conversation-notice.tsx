import { memo, type ReactNode } from 'react';
import { ArrowUpRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ConversationNoticeProps {
  /** One line describing what happened, for example a finished task. */
  text: string;
  icon?: ReactNode;
  /** Label of the optional action, for example "查看". */
  actionLabel?: string;
  onAction?: () => void;
}

/** A centered system notice between turns, used instead of a user bubble for messages the app sent. */
export const ConversationNotice = memo(function ConversationNotice({
  text,
  icon,
  actionLabel,
  onAction,
}: ConversationNoticeProps) {
  return (
    <div
      data-slot="conversation-notice"
      role="note"
      className={cn(
        'baton-conversation flex min-h-6 min-w-0 items-center text-[11.5px]/4 text-muted-foreground',
        'gap-2.5',
      )}
    >
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 [&_button]:h-4 [&_button]:px-0 [&_button]:text-[11.5px]/4',
        )}
      >
        {icon}
        <span className="min-w-0 wrap-anywhere">{text}</span>
        {actionLabel && onAction && (
          <Button size="inline" variant="link" onClick={onAction}>
            {actionLabel}
            <ArrowUpRight size={11.5} aria-hidden="true" />
          </Button>
        )}
      </span>
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
    </div>
  );
});
