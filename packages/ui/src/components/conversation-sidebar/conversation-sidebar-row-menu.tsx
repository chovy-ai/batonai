import { type ComponentType, type MouseEvent, memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  Archive,
  ArchiveRestore,
  Copy,
  ExternalLink,
  Folder,
  GitFork,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from '../../icons';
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
  readonly filterProject?: string;
  readonly copyPath?: string;
  readonly openInEditor?: string;
  readonly copyId?: string;
  readonly fork?: string;
}

export interface ConversationSidebarRowMenuProps {
  readonly id: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly isDraft: boolean;
  readonly open?: boolean;
  readonly anchorPosition?: { readonly x: number; readonly y: number } | null;
  readonly labels: ConversationSidebarRowMenuLabels;
  readonly onOpenChange?: (open: boolean) => void;
  readonly onStartRename?: (id: string) => void;
  readonly onTogglePin?: (id: string, pinned: boolean) => void;
  readonly onToggleArchive?: (id: string, archived: boolean) => void;
  readonly onFilterProject?: (id: string) => void;
  readonly onCopyPath?: (id: string) => void;
  readonly onOpenInEditor?: (id: string) => void;
  readonly onCopyId?: (id: string) => void;
  readonly onFork?: (id: string) => void;
  readonly onRemove?: (id: string) => void;
}

type IconComponent = ComponentType<{ readonly className?: string }>;

function renderItem(
  visible: boolean,
  label: string | undefined,
  Icon: IconComponent,
  onClick: (() => void) | undefined,
) {
  if (!visible || !label || !onClick) {
    return null;
  }
  return (
    <MenuItem onClick={onClick}>
      <Icon className="size-3.5" />
      <span>{label}</span>
    </MenuItem>
  );
}

function renderNonDraftItems(
  props: ConversationSidebarRowMenuProps,
  h: Readonly<Record<string, () => void>>,
) {
  if (props.isDraft) {
    return null;
  }
  const { labels, pinned, archived } = props;
  const hasSecondary = Boolean(
    (props.onFilterProject && labels.filterProject) ||
      (props.onCopyPath && labels.copyPath) ||
      (props.onOpenInEditor && labels.openInEditor) ||
      (props.onCopyId && labels.copyId) ||
      (props.onFork && labels.fork),
  );
  return (
    <>
      {renderItem(
        Boolean(props.onTogglePin),
        pinned ? labels.unpin : labels.pin,
        pinned ? PinOff : Pin,
        h.togglePin,
      )}
      {renderItem(Boolean(props.onStartRename), labels.rename, Pencil, h.startRename)}
      {renderItem(
        Boolean(props.onToggleArchive),
        archived ? labels.restore : labels.archive,
        archived ? ArchiveRestore : Archive,
        h.toggleArchive,
      )}
      {hasSecondary ? <MenuSeparator /> : null}
      {renderItem(Boolean(props.onFilterProject), labels.filterProject, Folder, h.filterProject)}
      {renderItem(Boolean(props.onCopyPath), labels.copyPath, Copy, h.copyPath)}
      {renderItem(Boolean(props.onOpenInEditor), labels.openInEditor, ExternalLink, h.openInEditor)}
      {renderItem(Boolean(props.onCopyId), labels.copyId, Copy, h.copyId)}
      {renderItem(Boolean(props.onFork), labels.fork, GitFork, h.fork)}
    </>
  );
}

export const ConversationSidebarRowMenu = memo(function ConversationSidebarRowMenu(
  props: ConversationSidebarRowMenuProps,
) {
  const { id, pinned, archived, isDraft, open, anchorPosition, labels, onOpenChange } = props;
  const stopPropagation = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  });
  const togglePin = usePersistCallback(() => props.onTogglePin?.(id, !pinned));
  const startRename = usePersistCallback(() => props.onStartRename?.(id));
  const toggleArchive = usePersistCallback(() => props.onToggleArchive?.(id, !archived));
  const filterProject = usePersistCallback(() => props.onFilterProject?.(id));
  const copyPath = usePersistCallback(() => props.onCopyPath?.(id));
  const openInEditor = usePersistCallback(() => props.onOpenInEditor?.(id));
  const copyId = usePersistCallback(() => props.onCopyId?.(id));
  const fork = usePersistCallback(() => props.onFork?.(id));
  const handleRemove = usePersistCallback(() => props.onRemove?.(id));

  const virtualAnchor = useMemo(() => {
    if (!anchorPosition) {
      return undefined;
    }
    return {
      getBoundingClientRect: () =>
        DOMRect.fromRect({ x: anchorPosition.x, y: anchorPosition.y, width: 0, height: 0 }),
    };
  }, [anchorPosition]);

  const handlers = {
    togglePin,
    startRename,
    toggleArchive,
    filterProject,
    copyPath,
    openInEditor,
    copyId,
    fork,
  };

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
        <MenuPopup
          anchor={virtualAnchor}
          align={virtualAnchor ? 'start' : 'end'}
          side="bottom"
          sideOffset={virtualAnchor ? 2 : 4}
        >
          {renderNonDraftItems(props, handlers)}
          {props.onRemove ? (
            <>
              {isDraft ? null : <MenuSeparator />}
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
