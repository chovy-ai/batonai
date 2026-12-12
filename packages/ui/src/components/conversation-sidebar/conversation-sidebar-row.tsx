import { type ChangeEvent, type KeyboardEvent, type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Pin } from '../../icons';
import { cn } from '../../lib/cn';
import { Input } from '../input/input';
import { Spinner } from '../spinner/spinner';
import {
  ConversationSidebarRowMenu,
  type ConversationSidebarRowMenuLabels,
} from './conversation-sidebar-row-menu';

export type ConversationRowStatus = 'running' | 'waiting' | 'unread' | 'ready';

export interface ConversationSidebarRowLabels extends ConversationSidebarRowMenuLabels {
  readonly untitled: string;
}

export interface ConversationSidebarRowProps {
  readonly id: string;
  readonly title: string;
  readonly preview?: string;
  readonly timestamp?: string;
  readonly status: ConversationRowStatus;
  readonly active: boolean;
  readonly pinned?: boolean;
  readonly archived?: boolean;
  readonly isDraft?: boolean;
  readonly editing?: boolean;
  readonly editingValue?: string;
  readonly labels: ConversationSidebarRowLabels;
  readonly onSelect: (id: string) => void;
  readonly onStartRename?: (id: string) => void;
  readonly onChangeRename?: (value: string) => void;
  readonly onCommitRename?: (id: string) => void;
  readonly onCancelRename?: () => void;
  readonly onTogglePin?: (id: string, pinned: boolean) => void;
  readonly onToggleArchive?: (id: string, archived: boolean) => void;
  readonly onRemove?: (id: string) => void;
}

export const ConversationSidebarRow = memo(function ConversationSidebarRow({
  id,
  title,
  preview,
  timestamp,
  status,
  active,
  pinned = false,
  archived = false,
  isDraft = false,
  editing = false,
  editingValue = '',
  labels,
  onSelect,
  onStartRename,
  onChangeRename,
  onCommitRename,
  onCancelRename,
  onTogglePin,
  onToggleArchive,
  onRemove,
}: ConversationSidebarRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSelect = usePersistCallback(() => onSelect(id));
  const handleDoubleClick = usePersistCallback(() => {
    if (!isDraft) {
      onStartRename?.(id);
    }
  });
  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setMenuOpen(true);
  });

  const handleRenameInput = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onChangeRename?.(event.target.value);
  });

  const handleRenameKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onCommitRename?.(id);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onCancelRename?.();
    }
  });

  const handleRenameBlur = usePersistCallback(() => onCommitRename?.(id));
  const displayTitle = title.trim() || labels.untitled;

  return (
    <div
      data-slot="conversation-sidebar-row"
      data-active={active || undefined}
      className={cn(
        'group relative flex min-h-8 items-center gap-2 rounded-lg px-(--baton-sidebar-row-content-inset) py-1.5 text-left transition-colors',
        active
          ? 'bg-sidebar-row-active text-sidebar-foreground shadow-2xs dark:shadow-none'
          : 'text-sidebar-foreground/85 hover:bg-sidebar-row-hover hover:text-sidebar-foreground',
      )}
    >
      {status !== 'ready' ? (
        <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden>
          {status === 'running' ? (
            <Spinner className="size-3 text-info" />
          ) : status === 'waiting' ? (
            <span className="size-1.5 rounded-full bg-warning" />
          ) : (
            <span className="size-1.5 rounded-full bg-success" />
          )}
        </span>
      ) : null}

      {editing ? (
        <Input
          autoFocus
          size="sm"
          value={editingValue}
          onChange={handleRenameInput}
          onKeyDown={handleRenameKeyDown}
          onBlur={handleRenameBlur}
          className="h-6 min-w-0 flex-1"
        />
      ) : (
        <button
          type="button"
          onClick={handleSelect}
          onDoubleClick={handleDoubleClick}
          onContextMenu={handleContextMenu}
          className="flex min-w-0 flex-1 cursor-pointer flex-col text-left outline-none"
        >
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[13px] font-normal leading-snug">{displayTitle}</span>
            {pinned ? (
              <Pin className="size-2.5 shrink-0 text-sidebar-muted-foreground" aria-hidden />
            ) : null}
          </span>
          {preview ? (
            <span className="truncate text-xs text-sidebar-muted-foreground">{preview}</span>
          ) : null}
        </button>
      )}

      {timestamp && !editing && !menuOpen ? (
        <span className="shrink-0 text-2xs tabular-nums text-sidebar-muted-foreground group-hover:hidden">
          {timestamp}
        </span>
      ) : null}

      {!editing ? (
        <ConversationSidebarRowMenu
          id={id}
          pinned={pinned}
          archived={archived}
          isDraft={isDraft}
          open={menuOpen}
          labels={labels}
          onOpenChange={setMenuOpen}
          onStartRename={onStartRename}
          onTogglePin={onTogglePin}
          onToggleArchive={onToggleArchive}
          onRemove={onRemove}
        />
      ) : null}
    </div>
  );
});
