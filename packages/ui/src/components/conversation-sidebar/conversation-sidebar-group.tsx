import { memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronRight, Folder, Plus } from '../../icons';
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
    <section data-slot="conversation-sidebar-group" className="flex flex-col gap-0.5">
      <div className="group flex h-7 items-center gap-1 px-1.5">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-2xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {expanded ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden />
          )}
          {showFolderIcon ? <Folder className="size-3 shrink-0" aria-hidden /> : null}
          <span className="truncate">{label}</span>
          {count !== undefined ? (
            <span className="shrink-0 text-2xs text-muted-foreground/70">{count}</span>
          ) : null}
        </button>
        {onAdd && addLabel ? (
          <Button
            variant="ghost"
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
        <div className="flex flex-col gap-0.5 pl-1">
          {children}
          {hiddenCount > 0 && showMoreLabel && onShowMore ? (
            <button
              type="button"
              onClick={handleShowMore}
              className="px-2 py-1 text-left text-2xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {showMoreLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
