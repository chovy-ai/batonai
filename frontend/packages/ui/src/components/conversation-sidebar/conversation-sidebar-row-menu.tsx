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
import { MenuSub } from '../menu/menu-sub';
import { MenuSubPopup } from '../menu/menu-sub-popup';
import { MenuSubTrigger } from '../menu/menu-sub-trigger';
import { MenuTrigger } from '../menu/menu-trigger';
import type {
  ConversationSidebarRowMenuLabels,
  ConversationSidebarRowMenuProps,
} from './conversation-sidebar-row-types';

export type { ConversationSidebarRowMenuLabels, ConversationSidebarRowMenuProps };

type IconComponent = ComponentType<{ readonly className?: string }>;

function renderItem(
  visible: boolean,
  label: string | undefined,
  Icon: IconComponent,
  onClick: (() => void) | undefined,
  disabled = false,
) {
  if (!visible || !label || !onClick) {
    return null;
  }
  return (
    <MenuItem disabled={disabled} onClick={onClick}>
      <Icon className="size-3.5" />
      <span>{label}</span>
    </MenuItem>
  );
}

function renderCopyGroup(
  props: ConversationSidebarRowMenuProps,
  h: Readonly<Record<string, () => void>>,
) {
  const { labels } = props;
  const hasPath = Boolean(props.onCopyPath && labels.copyPath);
  const hasId = Boolean(props.onCopyId && labels.copyId);
  if (hasPath && hasId && labels.copyGroup) {
    return (
      <MenuSub>
        <MenuSubTrigger>
          <Copy className="size-3.5" />
          <span>{labels.copyGroup}</span>
        </MenuSubTrigger>
        <MenuSubPopup>
          {renderItem(hasId, labels.copyId, Copy, h.copyId)}
          {renderItem(hasPath, labels.copyPath, Folder, h.copyPath)}
        </MenuSubPopup>
      </MenuSub>
    );
  }
  return (
    <>
      {renderItem(hasPath, labels.copyPath, Copy, h.copyPath)}
      {renderItem(hasId, labels.copyId, Copy, h.copyId)}
    </>
  );
}

function renderNonDraftItems(
  props: ConversationSidebarRowMenuProps,
  h: Readonly<Record<string, () => void>>,
) {
  if (props.isDraft) {
    return null;
  }
  const { labels, pinned, archived, isRunning = false } = props;
  const hasStatus = Boolean(props.onTogglePin || props.onToggleArchive);
  const hasEdit = Boolean(
    props.onStartRename ||
      (props.onFork && labels.fork) ||
      (props.onFilterProject && labels.filterProject),
  );
  const hasTransfer = Boolean(
    (props.onOpenInEditor && labels.openInEditor) ||
      (props.onCopyPath && labels.copyPath) ||
      (props.onCopyId && labels.copyId),
  );

  return (
    <>
      {renderItem(
        Boolean(props.onTogglePin),
        pinned ? labels.unpin : labels.pin,
        pinned ? PinOff : Pin,
        h.togglePin,
      )}
      {renderItem(
        Boolean(props.onToggleArchive),
        archived ? labels.restore : labels.archive,
        archived ? ArchiveRestore : Archive,
        h.toggleArchive,
        !archived && isRunning,
      )}
      {hasStatus && hasEdit ? <MenuSeparator /> : null}
      {renderItem(Boolean(props.onStartRename), labels.rename, Pencil, h.startRename)}
      {renderItem(Boolean(props.onFork), labels.fork, GitFork, h.fork)}
      {renderItem(Boolean(props.onFilterProject), labels.filterProject, Folder, h.filterProject)}
      {(hasStatus || hasEdit) && hasTransfer ? <MenuSeparator /> : null}
      {renderItem(Boolean(props.onOpenInEditor), labels.openInEditor, ExternalLink, h.openInEditor)}
      {renderCopyGroup(props, h)}
    </>
  );
}

export const ConversationSidebarRowMenu = memo(function ConversationSidebarRowMenu(
  props: ConversationSidebarRowMenuProps,
) {
  const { id, pinned, archived, isDraft, open, anchorPosition, labels, onOpenChange } = props;
  const stopPropagation = usePersistCallback((e: MouseEvent<HTMLButtonElement>) =>
    e.stopPropagation(),
  );
  const handlers = {
    togglePin: usePersistCallback(() => props.onTogglePin?.(id, !pinned)),
    startRename: usePersistCallback(() => props.onStartRename?.(id)),
    toggleArchive: usePersistCallback(() => props.onToggleArchive?.(id, !archived)),
    filterProject: usePersistCallback(() => props.onFilterProject?.(id)),
    copyPath: usePersistCallback(() => props.onCopyPath?.(id)),
    openInEditor: usePersistCallback(() => props.onOpenInEditor?.(id)),
    copyId: usePersistCallback(() => props.onCopyId?.(id)),
    fork: usePersistCallback(() => props.onFork?.(id)),
  };
  const handleRemove = usePersistCallback(() => props.onRemove?.(id));
  const virtualAnchor = useMemo(
    () =>
      anchorPosition
        ? {
            getBoundingClientRect: () =>
              DOMRect.fromRect({ x: anchorPosition.x, y: anchorPosition.y, width: 0, height: 0 }),
          }
        : undefined,
    [anchorPosition],
  );

  return (
    <div
      className={cn(
        'flex shrink-0 items-center transition-opacity',
        open
          ? 'w-auto overflow-visible opacity-100'
          : 'w-0 overflow-hidden opacity-0 group-hover/sidebar-row:w-auto group-hover/sidebar-row:overflow-visible group-hover/sidebar-row:opacity-100 focus-within:w-auto focus-within:overflow-visible focus-within:opacity-100',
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
