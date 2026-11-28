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
        'baton-conversation flex min-h-6 min-w-0 items-center text-stream-action/4 text-muted-foreground',
        'gap-2.5',
      )}
    >
      <span aria-hidden="true" className="h-0 min-w-4 flex-1 ring-shadow-stream-rule" />
      <span
        className={cn(
          'flex min-w-0 w-[calc-size(max-content,round(nearest,size,2px))] items-center gap-1.75 [&_button]:h-4 [&_button]:px-0 [&_button]:text-stream-action/4',
          actionLabel && onAction && 'gap-2.5',
        )}
      >
        {icon}
        <span className="min-w-0 translate-y-[0.3px] overflow-hidden whitespace-nowrap">
          {text}
        </span>
        {actionLabel && onAction && (
          <Button size="inline" variant="link" onClick={onAction}>
            {actionLabel}
            <ArrowUpRight size={14} className="size-3.5" aria-hidden="true" />
          </Button>
        )}
      </span>
      <span aria-hidden="true" className="h-0 min-w-4 flex-1 ring-shadow-stream-rule" />
    </div>
  );
});
