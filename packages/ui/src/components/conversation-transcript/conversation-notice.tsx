import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ConversationNoticeProps {
  /** One line describing what happened, for example a finished task. */
  text: string;
  /** Label of the optional action, for example "查看". */
  actionLabel?: string;
  onAction?: () => void;
}

/** A centered system notice between turns, used instead of a user bubble for messages the app sent. */
export const ConversationNotice = memo(function ConversationNotice({
  text,
  actionLabel,
  onAction,
}: ConversationNoticeProps) {
  return (
    <div
      data-slot="conversation-notice"
      role="note"
      className={cn(
        'flex min-h-4.5 min-w-0 items-center text-[8px]/3 text-muted-foreground',
        actionLabel && onAction ? 'gap-4.75' : 'gap-5.875',
      )}
    >
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
      <span
        className={cn(
          'flex min-w-0 -translate-y-0.125 items-center gap-2 [&_button]:h-3 [&_button]:px-0 [&_button]:text-[8px]/3',
          actionLabel && onAction && '-translate-x-0.75',
        )}
      >
        <span className="min-w-0 wrap-anywhere">{text}</span>
        {actionLabel && onAction && (
          <Button size="inline" variant="link" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </span>
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
    </div>
  );
});
