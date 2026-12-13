import { type KeyboardEvent, type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, Plus } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ConversationProjectIcon } from './conversation-project-icon';

export type FolderStatusDot = 'waiting' | 'failed' | 'unread' | 'running';

const DOT_CLASS_NAME: Record<FolderStatusDot, string> = {
  waiting: 'bg-warning',
  failed: 'bg-error',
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
  readonly folderStatusLabel?: string;
  readonly addLabel?: string;
  readonly onToggle: () => void;
  readonly onAdd?: () => void;
  readonly onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onContextMenuKey?: (position: { readonly x: number; readonly y: number }) => void;
}

export const ConversationFolderHeader = memo(function ConversationFolderHeader({
  label,
  count,
  expanded,
  showFolderIcon,
  projectIconDataUrl,
  folderStatusDot,
  folderStatusLabel,
  addLabel,
  onToggle,
  onAdd,
  onContextMenu,
  onContextMenuKey,
}: ConversationFolderHeaderProps) {
  const handleAdd = usePersistCallback(() => onAdd?.());
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (!onContextMenuKey) {
      return;
    }
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      onContextMenuKey({ x: rect.left, y: rect.bottom });
    }
  });
  const showCount = showFolderIcon
    ? !expanded && count !== undefined && count > 0
    : count !== undefined && count > 0;
  const hasAddAction = Boolean(onAdd && addLabel);

  return (
    <div className="group/folder relative flex h-8 items-center rounded-lg transition-colors hover:bg-sidebar-row-hover">
      <button
        type="button"
        onClick={onToggle}
        onContextMenu={onContextMenu}
        onKeyDown={handleKeyDown}
        aria-expanded={expanded}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-(--baton-sidebar-row-content-inset) text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {showFolderIcon ? (
          <ConversationProjectIcon
            title={label}
            iconDataUrl={projectIconDataUrl}
            className="size-4 shrink-0"
          />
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
            data-slot="folder-status-dot"
            data-status={folderStatusDot}
            className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASS_NAME[folderStatusDot])}
          >
            {folderStatusLabel ? <span className="sr-only">{folderStatusLabel}</span> : null}
          </span>
        ) : null}
        <span
          className={cn(
            'flex min-w-0 shrink-0 justify-end',
            hasAddAction && 'group-hover/folder:min-w-4 group-focus-within/folder:min-w-4',
            !showCount &&
              hasAddAction &&
              '-ml-2.5 group-hover/folder:ml-0 group-focus-within/folder:ml-0',
          )}
        >
          {showCount ? (
            <span
              className={cn(
                'text-xs font-normal tabular-nums text-sidebar-muted-foreground',
                hasAddAction && 'group-hover/folder:invisible group-focus-within/folder:invisible',
              )}
            >
              {count}
            </span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-3 shrink-0 text-sidebar-muted-foreground transition-transform',
            !expanded && '-rotate-90',
          )}
        />
      </button>

      {hasAddAction && addLabel ? (
        <span className="absolute inset-y-0 right-6 flex items-center opacity-0 transition-opacity group-hover/folder:opacity-100 focus-within:opacity-100">
          <SharedTooltipTrigger label={addLabel} side="right">
            <Button variant="ghost-muted" size="icon-xs" aria-label={addLabel} onClick={handleAdd}>
              <Plus className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        </span>
      ) : null}
    </div>
  );
});
