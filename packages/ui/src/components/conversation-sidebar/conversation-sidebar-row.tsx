import { memo, useMemo, useRef } from 'react';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ConversationHoverCard } from './conversation-hover-card';
import { ConversationSidebarRowBody } from './conversation-sidebar-row-body';
import { ConversationSidebarRowMenu } from './conversation-sidebar-row-menu';
import { ConversationSidebarRowTrailing } from './conversation-sidebar-row-trailing';
import {
  type ConversationSidebarRowProps,
  normalizeRowFlags,
} from './conversation-sidebar-row-types';
import { useSidebarRowDrag } from './use-sidebar-row-drag';
import { useSidebarRowHandlers } from './use-sidebar-row-handlers';

export type {
  ConversationRowStatus,
  ConversationSidebarRowLabels,
  ConversationSidebarRowProps,
} from './conversation-sidebar-row-types';

const HOVER_CARD_POPUP_CLASS =
  'dropdown-glass max-w-80 text-left whitespace-normal shadow-xl shadow-scrim/25 before:hidden';

export const ConversationSidebarRow = memo(function ConversationSidebarRow(
  props: ConversationSidebarRowProps,
) {
  const { id, title, preview, labels } = props;
  const { pinned, archived, isDraft, editing, editingValue, showJumpHints, draggableEnabled } =
    normalizeRowFlags(props);

  const rowRef = useRef<HTMLDivElement | null>(null);
  const dragging = useSidebarRowDrag(rowRef, {
    id,
    pinned,
    archived,
    enabled: draggableEnabled && !isDraft && !editing,
  });
  const {
    menuOpen,
    menuPos,
    handleSelect,
    handleDoubleClick,
    handleContextMenu,
    handleMenuOpenChange,
    handleQuickArchive,
    handleQuickUnpin,
    handleRenameInput,
    handleRenameKeyDown,
    handleRenameBlur,
  } = useSidebarRowHandlers(props, { archived, isDraft });

  const displayTitle = title.trim() || labels.untitled;
  const shouldRecede = props.status === 'ready' && !props.active;
  const { backgroundTasks, cwd, projectTitle, provider } = props;
  const hoverCard = useMemo(
    () => (
      <ConversationHoverCard
        title={displayTitle}
        projectTitle={projectTitle}
        cwd={cwd}
        provider={provider}
        backgroundTasks={backgroundTasks}
        backgroundTasksLabel={labels.backgroundTasksCount}
        preview={preview}
      />
    ),
    [
      backgroundTasks,
      cwd,
      displayTitle,
      labels.backgroundTasksCount,
      preview,
      projectTitle,
      provider,
    ],
  );

  const rowContent = (
    <div
      ref={rowRef}
      data-slot="conversation-sidebar-row"
      data-active={props.active || undefined}
      data-status={props.status}
      data-dragging={dragging || undefined}
      className={cn(
        'group relative flex min-h-8 items-center gap-2 rounded-lg px-(--baton-sidebar-row-content-inset) py-1.5 text-left transition-colors',
        props.active
          ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70'
          : 'hover:bg-sidebar-row-hover hover:text-sidebar-foreground',
        shouldRecede ? 'text-foreground/75' : 'text-sidebar-foreground',
        dragging && 'opacity-45',
      )}
    >
      <ConversationSidebarRowBody
        displayTitle={displayTitle}
        preview={preview}
        provider={props.provider}
        backgroundTasks={props.backgroundTasks}
        status={props.status}
        active={props.active}
        editing={editing}
        editingValue={editingValue}
        onSelect={handleSelect}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onRenameInput={handleRenameInput}
        onRenameKeyDown={handleRenameKeyDown}
        onRenameBlur={handleRenameBlur}
      />
      {!editing ? (
        <>
          <ConversationSidebarRowTrailing
            status={props.status}
            pinned={pinned}
            archived={archived}
            isDraft={isDraft}
            menuOpen={menuOpen}
            timestamp={props.timestamp}
            runningDuration={props.runningDuration}
            jumpIndex={props.jumpIndex}
            showJumpHints={showJumpHints}
            unpinLabel={labels.unpin}
            archiveLabel={labels.archive}
            restoreLabel={labels.restore}
            onQuickUnpin={props.onTogglePin ? handleQuickUnpin : undefined}
            onQuickArchive={props.onToggleArchive ? handleQuickArchive : undefined}
          />
          <ConversationSidebarRowMenu
            id={id}
            pinned={pinned}
            archived={archived}
            isDraft={isDraft}
            open={menuOpen}
            anchorPosition={menuPos}
            labels={labels}
            onOpenChange={handleMenuOpenChange}
            onStartRename={props.onStartRename}
            onTogglePin={props.onTogglePin}
            onToggleArchive={props.onToggleArchive}
            onFilterProject={props.onFilterProject}
            onCopyPath={props.onCopyPath}
            onOpenInEditor={props.onOpenInEditor}
            onCopyId={props.onCopyId}
            onFork={props.onFork}
            onRemove={props.onRemove}
          />
        </>
      ) : null}
    </div>
  );

  return (
    <SharedTooltipTrigger
      content={hoverCard}
      side="right"
      align="start"
      sideOffset={8}
      delay={450}
      disabled={editing || menuOpen || dragging || isDraft}
      className={HOVER_CARD_POPUP_CLASS}
    >
      {rowContent}
    </SharedTooltipTrigger>
  );
});
