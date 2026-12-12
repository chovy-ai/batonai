import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, SquarePen } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ConversationProjectIcon } from './conversation-project-icon';

export type FolderStatusDot = 'waiting' | 'unread' | 'running';

const DOT_CLASS_NAME: Record<FolderStatusDot, string> = {
  waiting: 'bg-warning',
  unread: 'bg-success',
  running: 'bg-info',
};

export interface ConversationFolderHeaderProps {
  readonly label: string;
  readonly count?: number;
  readonly expanded: boolean;
  readonly showFolderIcon: boolean;
  readonly projectIconDataUrl?: string;
  readonly folderStatusDot?: FolderStatusDot;
  readonly addLabel?: string;
  readonly onToggle: () => void;
  readonly onAdd?: () => void;
  readonly onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ConversationFolderHeader = memo(function ConversationFolderHeader({
  label,
  count,
  expanded,
  showFolderIcon,
  projectIconDataUrl,
  folderStatusDot,
  addLabel,
  onToggle,
  onAdd,
  onContextMenu,
}: ConversationFolderHeaderProps) {
  const handleAdd = usePersistCallback(() => onAdd?.());
  const showCount = showFolderIcon
    ? !expanded && count !== undefined && count > 0
    : count !== undefined && count > 0;

  return (
    <div className="group/folder relative flex h-8 items-center rounded-lg transition-colors hover:bg-sidebar-row-hover">
      <button
        type="button"
        onClick={onToggle}
        onContextMenu={onContextMenu}
        aria-expanded={expanded}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 px-(--baton-sidebar-row-content-inset) text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {showFolderIcon ? (
          <ConversationProjectIcon iconDataUrl={projectIconDataUrl} className="size-4" />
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
        {showFolderIcon && !expanded && folderStatusDot ? (
          <span
            aria-hidden
            data-slot="folder-status-dot"
            data-status={folderStatusDot}
            className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASS_NAME[folderStatusDot])}
          />
        ) : null}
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
          <SharedTooltipTrigger label={addLabel} side="right">
            <Button variant="ghost-muted" size="icon-xs" aria-label={addLabel} onClick={handleAdd}>
              <SquarePen className="size-3.5" />
            </Button>
          </SharedTooltipTrigger>
        </span>
      ) : null}
    </div>
  );
});
