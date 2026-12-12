import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronRight, Folder, Plus } from '../../icons';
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

  return (
    <section
      data-slot="conversation-sidebar-group"
      className={cn('flex flex-col gap-0.5', className)}
    >
      <div className="group flex h-8 items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-sidebar-row-hover">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-xs font-medium text-sidebar-muted-foreground transition-colors hover:text-sidebar-foreground"
        >
          {expanded ? (
            <ChevronDown className="size-3.5 shrink-0 opacity-75" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 opacity-75" aria-hidden />
          )}
          {showFolderIcon ? (
            <Folder className="size-3.5 shrink-0 text-(--baton-sidebar-icon-color)" aria-hidden />
          ) : null}
          <span className="truncate">{label}</span>
          {count !== undefined ? (
            <span className="ml-auto shrink-0 text-xs font-normal tabular-nums text-sidebar-muted-foreground/75">
              {count}
            </span>
          ) : null}
        </button>
        {onAdd && addLabel ? (
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={addLabel}
            onClick={handleAdd}
            className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Plus className="size-3" />
          </Button>
        ) : null}
      </div>

      {expanded ? (
        <div className="flex flex-col gap-px pl-1">
          {children}
          {hiddenCount > 0 && showMoreLabel && onShowMore ? (
            <button
              type="button"
              onClick={handleShowMore}
              className="flex h-7 items-center gap-1.5 rounded-md px-2 text-left text-xs text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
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
