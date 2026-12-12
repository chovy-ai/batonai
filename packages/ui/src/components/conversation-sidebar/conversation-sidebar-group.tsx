import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, Folder, SquarePen } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';

export interface ConversationSidebarGroupProps {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  readonly expanded: boolean;
  readonly showFolderIcon?: boolean;
  readonly hiddenCount?: number;
  readonly showMoreLabel?: string;
  readonly addLabel?: string;
  readonly className?: string;
  readonly onToggle: (id: string) => void;
  readonly onAdd?: (id: string) => void;
  readonly onShowMore?: (id: string) => void;
  readonly children: ReactNode;
}

export const ConversationSidebarGroup = memo(function ConversationSidebarGroup({
  id,
  label,
  count,
  expanded,
  showFolderIcon = false,
  hiddenCount = 0,
  showMoreLabel,
  addLabel,
  className,
  onToggle,
  onAdd,
  onShowMore,
  children,
}: ConversationSidebarGroupProps) {
  const handleToggle = usePersistCallback(() => {
    onToggle(id);
  });

  const handleAdd = usePersistCallback(() => {
    onAdd?.(id);
  });

  const handleShowMore = usePersistCallback(() => {
    onShowMore?.(id);
  });

  const showCount = showFolderIcon
    ? !expanded && count !== undefined && count > 0
    : count !== undefined && count > 0;

  return (
    <section
      data-slot="conversation-sidebar-group"
      className={cn('flex flex-col gap-0.5', className)}
    >
      <div className="group/folder relative flex h-8 items-center rounded-lg transition-colors hover:bg-sidebar-row-hover">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={expanded}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 px-(--baton-sidebar-row-content-inset) text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {showFolderIcon ? (
            <Folder className="size-4 shrink-0 text-(--baton-sidebar-icon-color)" aria-hidden />
          ) : null}
          <span
            className={cn(
              'min-w-0 flex-1 truncate font-medium',
              showFolderIcon
                ? 'text-sm text-sidebar-foreground/90'
                : 'text-xs text-sidebar-muted-foreground',
            )}
          >
            {label}
          </span>
          {showCount ? (
            <span
              className={cn(
                'shrink-0 text-xs font-normal tabular-nums text-sidebar-muted-foreground',
                onAdd && 'group-hover/folder:invisible group-focus-within/folder:invisible',
              )}
            >
              {count}
            </span>
          ) : null}
          <ChevronDown
            aria-hidden
            className={cn(
              'size-3 shrink-0 text-sidebar-muted-foreground transition-transform',
              !expanded && '-rotate-90',
            )}
          />
        </button>

        {onAdd && addLabel ? (
          <span className="absolute inset-y-0 right-6 flex items-center opacity-0 transition-opacity group-hover/folder:opacity-100 focus-within:opacity-100">
            <Button variant="ghost-muted" size="icon-xs" aria-label={addLabel} onClick={handleAdd}>
              <SquarePen className="size-3.5" />
            </Button>
          </span>
        ) : null}
      </div>

      {expanded ? (
        <div className="flex flex-col gap-px">
          {children}
          {hiddenCount > 0 && showMoreLabel && onShowMore ? (
            <button
              type="button"
              onClick={handleShowMore}
              className="flex h-7 items-center gap-1.5 rounded-lg px-(--baton-sidebar-row-content-inset) text-left text-xs text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
            >
              <ChevronDown className="size-3.5 shrink-0" aria-hidden />
              <span>{showMoreLabel}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
