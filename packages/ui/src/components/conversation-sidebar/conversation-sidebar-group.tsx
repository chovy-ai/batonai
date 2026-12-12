import { type MouseEvent, memo, type ReactNode, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronDown, ChevronUp } from '../../icons';
import { cn } from '../../lib/cn';
import { CollapsibleSectionHeader } from '../collapsible-section-header/collapsible-section-header';
import { ConversationFolderHeader, type FolderStatusDot } from './conversation-folder-header';
import {
  ConversationFolderMenu,
  type ConversationFolderMenuLabels,
} from './conversation-folder-menu';
import { SidebarDropZone, type SidebarDropZoneKind } from './sidebar-drop-zone';

export type { FolderStatusDot } from './conversation-folder-header';
export type { ConversationFolderMenuLabels } from './conversation-folder-menu';
export type { SidebarDropZoneKind } from './sidebar-drop-zone';

export interface ConversationSidebarGroupProps {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  readonly expanded: boolean;
  readonly variant?: 'default' | 'shelf';
  readonly shelfTone?: 'muted' | 'emphasized' | 'accent';
  readonly showFolderIcon?: boolean;
  readonly projectIconDataUrl?: string;
  readonly folderStatusDot?: FolderStatusDot;
  readonly pinnedProject?: boolean;
  readonly hiddenCount?: number;
  readonly showMoreLabel?: string;
  readonly showLessLabel?: string;
  readonly canShowLess?: boolean;
  readonly addLabel?: string;
  readonly folderMenuLabels?: ConversationFolderMenuLabels;
  readonly dropZone?: SidebarDropZoneKind;
  readonly dropBoundaryLabel?: string;
  readonly dropActionBadgeLabel?: string;
  readonly hideWhenEmpty?: boolean;
  readonly className?: string;
  readonly onToggle: (id: string) => void;
  readonly onAdd?: (id: string) => void;
  readonly onShowMore?: (id: string) => void;
  readonly onShowLess?: (id: string) => void;
  readonly onFilterProject?: (id: string) => void;
  readonly onTogglePinProject?: (id: string) => void;
  readonly onOpenInEditor?: (id: string) => void;
  readonly onHideProject?: (id: string) => void;
  readonly onDropConversation?: (conversationId: string, zone: SidebarDropZoneKind) => void;
  readonly children: ReactNode;
}

const OVERFLOW_BUTTON_CLASS =
  'flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-(--baton-sidebar-row-content-inset) text-left text-xs text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground';

function renderGroupHeader(
  props: ConversationSidebarGroupProps,
  shelfAccessory: ReactNode,
  handleToggle: () => void,
  handleAdd: () => void,
  handleContextMenu: (event: MouseEvent<HTMLButtonElement>) => void,
) {
  if (props.variant === 'shelf') {
    return (
      <CollapsibleSectionHeader
        expanded={props.expanded}
        tone={props.shelfTone ?? 'muted'}
        accessory={shelfAccessory}
        onClick={handleToggle}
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
      addLabel={props.addLabel}
      onToggle={handleToggle}
      onAdd={props.onAdd ? handleAdd : undefined}
      onContextMenu={handleContextMenu}
    />
  );
}

function renderOverflowButton(
  props: ConversationSidebarGroupProps,
  handleShowMore: () => void,
  handleShowLess: () => void,
) {
  if ((props.hiddenCount ?? 0) > 0 && props.showMoreLabel && props.onShowMore) {
    return (
      <button type="button" onClick={handleShowMore} className={OVERFLOW_BUTTON_CLASS}>
        <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        <span>{props.showMoreLabel}</span>
      </button>
    );
  }
  if (props.canShowLess && props.showLessLabel && props.onShowLess) {
    return (
      <button type="button" onClick={handleShowLess} className={OVERFLOW_BUTTON_CLASS}>
        <ChevronUp className="size-3.5 shrink-0" aria-hidden />
        <span>{props.showLessLabel}</span>
      </button>
    );
  }
  return null;
}

export const ConversationSidebarGroup = memo(function ConversationSidebarGroup(
  props: ConversationSidebarGroupProps,
) {
  const { id, label, count, expanded, showFolderIcon = false, folderMenuLabels, dropZone } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ readonly x: number; readonly y: number } | null>(null);

  const handleToggle = usePersistCallback(() => props.onToggle(id));
  const handleAdd = usePersistCallback(() => props.onAdd?.(id));
  const handleShowMore = usePersistCallback(() => props.onShowMore?.(id));
  const handleShowLess = usePersistCallback(() => props.onShowLess?.(id));
  const handleContextMenu = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (!showFolderIcon || !folderMenuLabels) {
      return;
    }
    event.preventDefault();
    setMenuPos({ x: event.clientX, y: event.clientY });
    setMenuOpen(true);
  });

  const shelfAccessory = useMemo(
    () =>
      count !== undefined && count > 0 ? (
        <span className="font-normal tabular-nums">{count}</span>
      ) : null,
    [count],
  );

  const isHiddenEmpty = Boolean(props.hideWhenEmpty) && (count ?? 0) === 0;
  const section = isHiddenEmpty ? null : (
    <section
      data-slot="conversation-sidebar-group"
      data-group-id={id}
      className={cn(
        'flex flex-col gap-0.5',
        showFolderIcon && 'mt-1.5 first:mt-0',
        !dropZone && props.className,
      )}
    >
      {renderGroupHeader(props, shelfAccessory, handleToggle, handleAdd, handleContextMenu)}
      {showFolderIcon && folderMenuLabels ? (
        <ConversationFolderMenu
          id={id}
          open={menuOpen}
          position={menuPos}
          pinned={props.pinnedProject ?? false}
          labels={folderMenuLabels}
          onOpenChange={setMenuOpen}
          onAdd={props.onAdd}
          onFilterProject={props.onFilterProject}
          onTogglePinProject={props.onTogglePinProject}
          onOpenInEditor={props.onOpenInEditor}
          onHideProject={props.onHideProject}
        />
      ) : null}
      {expanded ? (
        <div className={cn('flex flex-col gap-px', showFolderIcon && 'ps-9')}>
          {props.children}
          {renderOverflowButton(props, handleShowMore, handleShowLess)}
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
      onDropConversation={props.onDropConversation}
      className={props.className}
    >
      {section}
    </SidebarDropZone>
  );
});
