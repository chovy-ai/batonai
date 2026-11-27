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
        className="grid h-24 min-w-0 grid-cols-1 content-start gap-1.5 rounded-(--baton-radius-delegation) bg-background px-3.5 pt-3.25 ring-shadow-divider"
      >
        <span
          aria-hidden="true"
          className="mb-1.5 ml-auto h-4.5 w-55.5 max-w-full rounded-md bg-skeleton"
        />
        <span aria-hidden="true" className="h-3 w-80 max-w-full rounded-sm bg-skeleton" />
        <span
          aria-hidden="true"
          className="h-3 w-105 max-w-full rounded-sm bg-skeleton opacity-70"
        />
        <span
          aria-hidden="true"
          className="h-2 w-45 max-w-full rounded-sm bg-skeleton opacity-50"
        />
      </div>
    );
  }
  return (
    <div
      data-slot="conversation-stream-state"
      data-state={state}
      className={cn(
        'flex min-h-25.5 min-w-0 flex-col items-center rounded-(--baton-radius-delegation) bg-sidebar px-3.5 text-center ring-shadow-divider',
        state === 'empty' ? 'pt-5.75 pb-3.5' : 'py-4.5',
      )}
    >
      {state === 'empty' && (
        <MessageSquare size={18} aria-hidden="true" className="mb-1.5 text-dim-foreground" />
      )}
      <p
        className={cn(
          'text-[12.5px]/4.5',
          state === 'empty'
            ? 'font-medium text-subtle-foreground'
            : 'font-semibold text-foreground',
        )}
      >
        {title}
      </p>
      {description && <p className="text-caption/4 text-muted-foreground">{description}</p>}
      {actionLabel && onAction && (
        <div className="[&>button]:h-6.25 [&>button]:px-2.75 [&>button]:text-caption [&>button]:font-semibold">
          <Button size="xs" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
});
