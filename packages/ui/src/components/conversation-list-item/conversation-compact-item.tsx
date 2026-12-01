import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import type { ConversationListItemProps } from './conversation-list-item-types';
import { InlineTitleEditor } from './inline-title-editor';

/**
 * Compact 32px single-line conversation row used for archived conversations:
 * project badge + truncated title + relative timestamp, desaturated at rest
 * and restoring full project badge hue and primary title color on hover/selection.
 */
export const ConversationCompactItem = memo(function ConversationCompactItem({
  title,
  renaming = false,
  renameDisabled,
  onCommitRename,
  onCancelRename,
  projectBadge,
  timestamp,
  actions,
  actionsVisible,
  selected,
  onSelect,
  onOpenInNewTab,
  onDoubleClickTitle,
}: ConversationListItemProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if ((event.metaKey || event.ctrlKey) && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
      return;
    }
    onSelect();
  });

  const handleMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
    }
  });

  const handleAuxClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.button === 1 && onOpenInNewTab) {
      event.preventDefault();
      onOpenInNewTab();
    }
  });

  const handleDoubleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!onDoubleClickTitle) {
      return;
    }
    event.preventDefault();
    onDoubleClickTitle();
  });

  const rowContent = (
    <>
      {projectBadge && (
        <span
          className={cn(
            'flex size-4.5 shrink-0 items-center justify-center motion-safe:transition-colors [&>[data-slot=project-icon]]:size-4.5 [&>[data-slot=project-icon]]:rounded-(--baton-radius-project-compact) [&>[data-slot=project-icon]]:text-stream-chip [&>[data-slot=project-icon]>span]:-translate-y-[1.1px]',
            selected
              ? ''
              : 'group-[:not(:hover)]/archived:[&>[data-tier=monogram]]:bg-(--baton-archived-badge-fill) group-[:not(:hover)]/archived:[&>[data-tier=monogram]]:text-(--baton-archived-badge-text)',
          )}
        >
          {projectBadge}
        </span>
      )}
      {renaming ? (
        <InlineTitleEditor
          initialTitle={title}
          disabled={renameDisabled}
          onCommit={onCommitRename}
          onCancel={onCancelRename}
        />
      ) : (
        <span
          className={cn(
            'min-w-0 flex-1 -translate-y-[0.5px] truncate text-label motion-safe:transition-colors',
            selected
              ? 'font-medium text-foreground'
              : 'text-muted-foreground/84 group-hover/archived:font-medium group-hover/archived:text-foreground group-focus-within/archived:text-foreground',
          )}
        >
          {title}
        </span>
      )}
      {timestamp && (
        <span
          className={cn(
            'shrink-0 translate-y-px font-mono text-caption text-muted-foreground/72 tabular-nums motion-safe:transition-opacity group-hover/archived:text-muted-foreground/92',
            Boolean(actions) &&
              'group-hover/archived:opacity-0 group-focus-within/archived:opacity-0 group-data-actions-visible/archived:opacity-0',
          )}
        >
          {timestamp}
        </span>
      )}
    </>
  );

  return (
    <div
      data-slot="conversation-list-item"
      data-density="compact"
      data-selected={selected || undefined}
      data-actions-visible={actionsVisible || undefined}
      className="baton-conversation-chrome group/archived relative min-w-0 rounded-(--baton-radius-stream-control) motion-safe:transition-colors hover:bg-(--baton-archived-hover) data-selected:bg-(--baton-archived-hover)"
    >
      {renaming ? (
        <div className="flex h-8 w-full min-w-0 items-center gap-2 px-2 text-start">
          {rowContent}
        </div>
      ) : (
        <button
          type="button"
          data-slot="conversation-list-open"
          aria-current={selected ? 'page' : undefined}
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onAuxClick={handleAuxClick}
          onDoubleClick={handleDoubleClick}
          className="flex h-8 w-full min-w-0 items-center gap-2 rounded-(--baton-radius-stream-control) px-2 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {rowContent}
        </button>
      )}
      {actions && !renaming && (
        <div
          data-visible={actionsVisible || undefined}
          className="pointer-events-none absolute top-1/2 end-1 flex -translate-y-1/2 items-center gap-0.5 opacity-0 motion-safe:transition-opacity group-focus-within/archived:pointer-events-auto group-focus-within/archived:opacity-100 group-hover/archived:pointer-events-auto group-hover/archived:opacity-100 data-visible:pointer-events-auto data-visible:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100"
        >
          {actions}
        </div>
      )}
    </div>
  );
});
