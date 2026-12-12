import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ExternalLink, EyeOff, Folder, Pin, PinOff, SquarePen } from '../../icons';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';

export interface ConversationFolderMenuLabels {
  readonly newInProject: string;
  readonly filterProject: string;
  readonly pinProject: string;
  readonly unpinProject: string;
  readonly openInEditor: string;
  readonly hideProject: string;
}

export interface ConversationFolderMenuProps {
  readonly id: string;
  readonly open: boolean;
  readonly position: { readonly x: number; readonly y: number } | null;
  readonly pinned?: boolean;
  readonly labels: ConversationFolderMenuLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly onAdd?: (id: string) => void;
  readonly onFilterProject?: (id: string) => void;
  readonly onTogglePinProject?: (id: string) => void;
  readonly onOpenInEditor?: (id: string) => void;
  readonly onHideProject?: (id: string) => void;
}

export const ConversationFolderMenu = memo(function ConversationFolderMenu({
  id,
  open,
  position,
  pinned = false,
  labels,
  onOpenChange,
  onAdd,
  onFilterProject,
  onTogglePinProject,
  onOpenInEditor,
  onHideProject,
}: ConversationFolderMenuProps) {
  const anchor = useMemo(() => {
    if (!position) {
      return undefined;
    }
    return {
      getBoundingClientRect: () =>
        DOMRect.fromRect({ x: position.x, y: position.y, width: 0, height: 0 }),
    };
  }, [position]);

  const handleAdd = usePersistCallback(() => onAdd?.(id));
  const handleFilter = usePersistCallback(() => onFilterProject?.(id));
  const handlePin = usePersistCallback(() => onTogglePinProject?.(id));
  const handleOpenInEditor = usePersistCallback(() => onOpenInEditor?.(id));
  const handleHide = usePersistCallback(() => onHideProject?.(id));

  if (!open && !position) {
    return null;
  }

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuPopup anchor={anchor} align="start" side="bottom" sideOffset={2}>
        {onAdd ? (
          <MenuItem onClick={handleAdd}>
            <SquarePen className="size-3.5" />
            <span>{labels.newInProject}</span>
          </MenuItem>
        ) : null}
        {onFilterProject ? (
          <MenuItem onClick={handleFilter}>
            <Folder className="size-3.5" />
            <span>{labels.filterProject}</span>
          </MenuItem>
        ) : null}
        {onTogglePinProject ? (
          <MenuItem onClick={handlePin}>
            {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
            <span>{pinned ? labels.unpinProject : labels.pinProject}</span>
          </MenuItem>
        ) : null}
        {onOpenInEditor ? (
          <MenuItem onClick={handleOpenInEditor}>
            <ExternalLink className="size-3.5" />
            <span>{labels.openInEditor}</span>
          </MenuItem>
        ) : null}
        {onHideProject ? (
          <>
            <MenuSeparator />
            <MenuItem variant="destructive" onClick={handleHide}>
              <EyeOff className="size-3.5" />
              <span>{labels.hideProject}</span>
            </MenuItem>
          </>
        ) : null}
      </MenuPopup>
    </Menu>
  );
});
