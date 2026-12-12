import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';

export interface ConversationSidebarRowMenuLabels {
  readonly actions: string;
  readonly pin: string;
  readonly unpin: string;
  readonly rename: string;
  readonly archive: string;
  readonly restore: string;
  readonly remove: string;
}

export interface ConversationSidebarRowMenuProps {
  readonly id: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly isDraft: boolean;
  readonly open?: boolean;
  readonly labels: ConversationSidebarRowMenuLabels;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onStartRename?: (id: string) => void;
  readonly onTogglePin?: (id: string, pinned: boolean) => void;
  readonly onToggleArchive?: (id: string, archived: boolean) => void;
  readonly onRemove?: (id: string) => void;
}

export const ConversationSidebarRowMenu = memo(function ConversationSidebarRowMenu({
  id,
  pinned,
  archived,
  isDraft,
  open,
  labels,
  onOpenChange,
  onStartRename,
  onTogglePin,
  onToggleArchive,
  onRemove,
}: ConversationSidebarRowMenuProps) {
  const stopPropagation = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });
  const handleStartRename = usePersistCallback(() => onStartRename?.(id));
  const handleTogglePin = usePersistCallback(() => onTogglePin?.(id, !pinned));
  const handleToggleArchive = usePersistCallback(() => onToggleArchive?.(id, !archived));
  const handleRemove = usePersistCallback(() => onRemove?.(id));

  return (
    <div
      className={cn(
        'shrink-0 items-center transition-opacity',
        open ? 'flex opacity-100' : 'hidden opacity-0 group-hover:flex group-hover:opacity-100',
      )}
    >
      <Menu open={open} onOpenChange={onOpenChange}>
        <MenuTrigger
          render={
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={labels.actions}
              onClick={stopPropagation}
            >
              <MoreHorizontal className="size-3.5" />
            </Button>
          }
        />
        <MenuPopup align="end">
          {!isDraft && onTogglePin ? (
            <MenuItem onClick={handleTogglePin}>
              {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
              <span>{pinned ? labels.unpin : labels.pin}</span>
            </MenuItem>
          ) : null}
          {!isDraft && onStartRename ? (
            <MenuItem onClick={handleStartRename}>
              <Pencil className="size-3.5" />
              <span>{labels.rename}</span>
            </MenuItem>
          ) : null}
          {!isDraft && onToggleArchive ? (
            <MenuItem onClick={handleToggleArchive}>
              {archived ? (
                <ArchiveRestore className="size-3.5" />
              ) : (
                <Archive className="size-3.5" />
              )}
              <span>{archived ? labels.restore : labels.archive}</span>
            </MenuItem>
          ) : null}
          {onRemove ? (
            <>
              {!isDraft ? <MenuSeparator /> : null}
              <MenuItem variant="destructive" onClick={handleRemove}>
                <Trash2 className="size-3.5" />
                <span>{labels.remove}</span>
              </MenuItem>
            </>
          ) : null}
        </MenuPopup>
      </Menu>
    </div>
  );
});
