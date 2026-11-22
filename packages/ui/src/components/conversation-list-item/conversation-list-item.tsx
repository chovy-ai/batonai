import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface ConversationListItemProps {
  readonly title: string;
  readonly summary?: string;
  readonly leading?: ReactNode;
  readonly trailing?: ReactNode;
  readonly actions?: ReactNode;
  readonly selected?: boolean;
  readonly onSelect: () => void;
}

export const ConversationListItem = memo(function ConversationListItem({
  title,
  summary,
  leading,
  trailing,
  actions,
  selected,
  onSelect,
}: ConversationListItemProps) {
  return (
    <div className="group relative flex min-w-0 items-center gap-1 rounded-md pe-1 hover:bg-muted">
      <button
        type="button"
        aria-current={selected ? 'page' : undefined}
        onClick={onSelect}
        className={cn(
          'flex w-full min-w-0 items-center gap-3 rounded-md px-2 py-2 text-start focus-visible:outline-2 focus-visible:outline-ring',
          selected && 'bg-muted font-medium',
        )}
      >
        {leading && (
          <span className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-background [&>svg]:size-4">
            {leading}
          </span>
        )}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate text-label">{title}</span>
          {summary && (
            <span className="truncate text-caption font-normal text-muted-foreground">
              {summary}
            </span>
          )}
        </span>
        {trailing && (
          <span className="shrink-0 text-caption text-muted-foreground">{trailing}</span>
        )}
      </button>
      {actions && (
        <div className="shrink-0 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
          {actions}
        </div>
      )}
    </div>
  );
});
