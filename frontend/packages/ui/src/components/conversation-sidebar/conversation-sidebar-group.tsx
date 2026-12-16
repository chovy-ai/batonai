import { type MouseEvent, memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown } from '../../icons';
import { cn } from '../../lib/cn';
import { CollapsibleSectionHeader } from '../collapsible-section-header/collapsible-section-header';
import { ConversationFolderHeader } from './conversation-folder-header';
import { ConversationFolderMenu } from './conversation-folder-menu';
import type { ConversationSidebarGroupProps } from './conversation-sidebar-group-types';
import { SidebarDropZone } from './sidebar-drop-zone';

export type { FolderStatusDot } from './conversation-folder-header';
export type { ConversationFolderMenuLabels } from './conversation-folder-menu';
export type { ConversationSidebarGroupProps } from './conversation-sidebar-group-types';
export type { SidebarDropZoneKind } from './sidebar-drop-zone';

const OVERFLOW_BUTTON_CLASS =
  'flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-md px-(--baton-sidebar-row-content-inset) text-left text-xs text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

function renderHeader(
  props: ConversationSidebarGroupProps,
  accessory: ReactNode,
  handlers: {
    readonly onToggle: () => void;
    readonly onAdd: () => void;
    readonly onContextMenu: (e: MouseEvent<HTMLButtonElement>) => void;
    readonly onContextMenuKey?: (pos: { readonly x: number; readonly y: number }) => void;
  },
) {
  if (props.variant === 'plain') {
    return null;
  }
  if (props.variant === 'shelf') {
    return (
      <CollapsibleSectionHeader
        expanded={props.expanded}
        tone={props.shelfTone ?? 'muted'}
        accessory={accessory}
        onClick={handlers.onToggle}
      >
        {props.label}
      </CollapsibleSectionHeader>
    );
  }
  return (
    <ConversationFolderHeader
      label={props.label}
      count={props.count}
      expanded={props.expanded}
      showFolderIcon={props.showFolderIcon ?? false}
      projectIconDataUrl={props.projectIconDataUrl}
      folderStatusDot={props.folderStatusDot}
      folderStatusLabel={props.folderStatusLabel}
      addLabel={props.addLabel}
      onToggle={handlers.onToggle}
      onAdd={props.onAdd ? handlers.onAdd : undefined}
      onContextMenu={handlers.onContextMenu}
      onContextMenuKey={handlers.onContextMenuKey}
    />
  );
}

function renderOverflow(
  props: ConversationSidebarGroupProps,
  onShowMore: () => void,
  onShowLess: () => void,
) {
  if ((props.hiddenCount ?? 0) > 0 && props.showMoreLabel && props.onShowMore) {
    return (
      <button type="button" onClick={onShowMore} className={OVERFLOW_BUTTON_CLASS}>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
        <span>{props.showMoreLabel}</span>
      </button>
    );
  }
  if (props.canShowLess && props.showLessLabel && props.onShowLess) {
    return (
      <button type="button" onClick={onShowLess} className={OVERFLOW_BUTTON_CLASS}>
        <ChevronDown className="size-4 shrink-0 rotate-180" aria-hidden />
        <span>{props.showLessLabel}</span>
      </button>
    );
  }
  return null;
}

function renderFolderMenu(
  props: ConversationSidebarGroupProps,
  menuOpen: boolean,
  menuPos: { readonly x: number; readonly y: number } | null,
  onOpenChange: (open: boolean) => void,
) {
  if (!props.showFolderIcon || !props.folderMenuLabels) {
    return null;
  }
  return (
    <ConversationFolderMenu
      id={props.id}
      open={menuOpen}
      position={menuPos}
      pinned={props.pinnedProject ?? false}
      labels={props.folderMenuLabels}
      onOpenChange={onOpenChange}
      onAdd={props.onAdd}
      onFilterProject={props.onFilterProject}
      onTogglePinProject={props.onTogglePinProject}
      onOpenInEditor={props.onOpenInEditor}
      onHideProject={props.onHideProject}
    />
  );
}

export const ConversationSidebarGroup = memo(function ConversationSidebarGroup(
  props: ConversationSidebarGroupProps,
) {
  const { id, label, count, expanded, showFolderIcon = false, folderMenuLabels, dropZone } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ readonly x: number; readonly y: number } | null>(null);
  const hasFolderMenu = showFolderIcon && Boolean(folderMenuLabels);

  const handleToggle = usePersistCallback(() => props.onToggle(id));
  const handleAdd = usePersistCallback(() => props.onAdd?.(id));
  const handleShowMore = usePersistCallback(() => props.onShowMore?.(id));
  const handleShowLess = usePersistCallback(() => props.onShowLess?.(id));
  const openMenuAt = usePersistCallback((pos: { readonly x: number; readonly y: number }) => {
    if (hasFolderMenu) {
      setMenuPos(pos);
      setMenuOpen(true);
    }
  });
  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (hasFolderMenu) {
      event.preventDefault();
      openMenuAt({ x: event.clientX, y: event.clientY });
    }
  });
  const shelfAccessory = useMemo(
    () => (count && count > 0 ? <span className="font-normal tabular-nums">{count}</span> : null),
    [count],
  );

  const isHiddenEmpty = Boolean(props.hideWhenEmpty) && (count ?? 0) === 0;
  const section = isHiddenEmpty ? null : (
    <section
      data-slot="conversation-sidebar-group"
      data-group-id={id}
      className={cn(
        'flex flex-col gap-0.5',
        showFolderIcon && 'mt-2 first:mt-0',
        !dropZone && props.className,
      )}
    >
      {renderHeader(props, shelfAccessory, {
        onToggle: handleToggle,
        onAdd: handleAdd,
        onContextMenu: handleContextMenu,
        onContextMenuKey: hasFolderMenu ? openMenuAt : undefined,
      })}
      {renderFolderMenu(props, menuOpen, menuPos, setMenuOpen)}
      {expanded ? (
        <div
          data-folder-rows={showFolderIcon ? 'true' : undefined}
          className={cn('flex flex-col gap-1', showFolderIcon && 'group/folder-list gap-px')}
        >
          {props.children}
          {renderOverflow(props, handleShowMore, handleShowLess)}
        </div>
      ) : null}
    </section>
  );

  if (!dropZone || !props.onDropConversation) {
    return section;
  }
  return (
    <SidebarDropZone
      zone={dropZone}
      boundaryLabel={props.dropBoundaryLabel ?? label}
      actionBadgeLabel={props.dropActionBadgeLabel ?? label}
      isEmpty={isHiddenEmpty}
      forceDragging={props.forceDropDragging}
      forceOver={props.forceDropOver}
      onDropConversation={props.onDropConversation}
      className={props.className}
    >
      {section}
    </SidebarDropZone>
  );
});
