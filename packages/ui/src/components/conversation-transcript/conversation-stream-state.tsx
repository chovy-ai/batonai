import { memo } from 'react';
import { MessageSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

interface ConversationStreamStateProps {
  state: 'loading' | 'empty' | 'missing';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Stable first-load and empty surfaces shared by the main and side conversation streams. */
export const ConversationStreamState = memo(function ConversationStreamState({
  state,
  title,
  description,
  actionLabel,
  onAction,
}: ConversationStreamStateProps) {
  if (state === 'loading') {
    return (
      <div
        data-slot="conversation-stream-state"
        data-state={state}
        role="status"
        aria-label={title}
        className="baton-conversation grid h-26 min-w-0 grid-cols-1 content-start gap-1.75 rounded-(--baton-radius-panel-compact) bg-background px-4 pt-3.5 ring-shadow-divider"
      >
        <span
          aria-hidden="true"
          className="mb-1.25 ml-auto h-5 w-61 max-w-full rounded-md bg-skeleton"
        />
        <span aria-hidden="true" className="h-3.25 w-87.5 max-w-full rounded-sm bg-skeleton" />
        <span
          aria-hidden="true"
          className="h-3.25 w-115 max-w-full rounded-sm bg-skeleton opacity-86"
        />
        <span
          aria-hidden="true"
          className="h-2.25 w-50 max-w-full rounded-sm bg-skeleton opacity-70"
        />
      </div>
    );
  }
  return (
    <div
      data-slot="conversation-stream-state"
      data-state={state}
      className={cn(
        'baton-conversation flex min-h-29 min-w-0 flex-col items-center rounded-(--baton-radius-panel-compact) bg-sidebar px-3.5 text-center ring-shadow-divider',
        state === 'empty' ? 'pt-5.5 pb-4.25' : 'pt-4.5 pb-5.5',
      )}
    >
      {state === 'empty' && (
        <MessageSquare size={20} aria-hidden="true" className="mb-2.5 text-dim-foreground" />
      )}
      <p
        className={cn(
          'text-stream-title/4.5',
          state === 'empty'
            ? '-translate-y-[1.4px] font-medium text-subtle-foreground'
            : 'translate-y-[0.6px] font-semibold text-foreground',
        )}
      >
        {title}
      </p>
      {description && <p className="mt-1 text-caption/4 text-muted-foreground">{description}</p>}
      {actionLabel && onAction && (
        <div className="mt-2.5 [&>button]:h-7 [&>button]:w-[calc-size(max-content,round(nearest,size,1px))] [&>button]:px-3 [&>button]:text-caption [&>button]:font-semibold">
          <Button size="xs" onClick={onAction}>
            <span className="-translate-y-px">{actionLabel}</span>
          </Button>
        </div>
      )}
    </div>
  );
});
