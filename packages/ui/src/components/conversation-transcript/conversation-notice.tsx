import { memo } from 'react';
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
      className="flex min-h-5 min-w-0 items-center gap-3 text-micro text-muted-foreground"
    >
      <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-divider" />
      <span className="flex min-w-0 items-center gap-1.5">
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
