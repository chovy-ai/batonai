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
  resolveRowStatusLabel,
} from './conversation-sidebar-row-types';
import { useSidebarRowDrag } from './use-sidebar-row-drag';
import { useSidebarRowHandlers } from './use-sidebar-row-handlers';

export type {
  ConversationRowStatus,
  ConversationSidebarRowLabels,
  ConversationSidebarRowProps,
} from './conversation-sidebar-row-types';

const HOVER_CARD_POPUP_CLASS = 'max-w-80 text-left whitespace-normal';

export const ConversationSidebarRow = memo(function ConversationSidebarRow(
  props: ConversationSidebarRowProps,
) {
  const { id, title, preview, labels } = props;
  const {
    pinned,
    archived,
    isDraft,
    hasUnsentDraft,
    inFolder,
    editing,
    editingValue,
    showJumpHints,
    draggableEnabled,
  } = normalizeRowFlags(props);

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
    handleRowKeyDown,
    handleMenuOpenChange,
    handleQuickArchive,
    handleQuickUnpin,
    handleRenameInput,
    handleRenameFocus,
    handleRenameKeyDown,
    handleRenameBlur,
  } = useSidebarRowHandlers(props, { archived, isDraft, editing });

  const displayTitle = title.trim() || labels.untitled;
  const statusLabel = resolveRowStatusLabel(props.status, labels);
  const shouldRecede = props.status === 'ready' && !props.active && !hasUnsentDraft;
  const { backgroundTasks, cwd, projectIconDataUrl, projectTitle, provider, status } = props;
  const hoverCard = useMemo(
    () => (
      <ConversationHoverCard
        title={displayTitle}
        projectTitle={projectTitle}
        projectIconDataUrl={projectIconDataUrl}
        cwd={cwd}
        provider={provider}
        backgroundTasks={backgroundTasks}
        backgroundTasksLabel={labels.backgroundTasksCount}
        status={status}
        statusLabel={statusLabel}
        preview={preview}
      />
    ),
    [
      backgroundTasks,
      cwd,
      displayTitle,
      labels.backgroundTasksCount,
      preview,
      projectIconDataUrl,
      projectTitle,
      provider,
      status,
      statusLabel,
    ],
  );

  const rowContent = (
    <div
      ref={rowRef}
      data-slot="conversation-sidebar-row"
      data-active={props.active || undefined}
      data-archived={archived || undefined}
      data-status={props.status}
      data-dragging={dragging || undefined}
      className={cn(
        'group/sidebar-row relative flex min-h-8 items-center gap-2 rounded-md px-(--baton-sidebar-row-content-inset) py-1.5 text-left transition-colors',
        inFolder ? 'ps-9' : 'group-data-[folder-rows=true]/folder-list:ps-9',
        props.active
          ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70 forced-colors:outline-2 forced-colors:outline-solid forced-colors:-outline-offset-2'
          : hasUnsentDraft
            ? 'bg-warning/4 text-sidebar-foreground hover:bg-warning/8'
            : 'hover:bg-sidebar-row-hover hover:text-sidebar-foreground',
        !props.active && !hasUnsentDraft && shouldRecede
          ? 'text-sidebar-muted-foreground dark:text-sidebar-muted-foreground/75'
          : 'text-sidebar-foreground',
        dragging && 'opacity-45',
      )}
    >
      <ConversationSidebarRowBody
        displayTitle={displayTitle}
        preview={preview}
        projectTitle={projectTitle}
        projectIconDataUrl={projectIconDataUrl}
        provider={provider}
        backgroundTasks={backgroundTasks}
        status={status}
        active={props.active}
        archived={archived}
        inFolder={inFolder}
        hasUnsentDraft={hasUnsentDraft}
        editing={editing}
        editingValue={editingValue}
        renameAriaLabel={labels.rename}
        onSelect={handleSelect}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onKeyDown={handleRowKeyDown}
        onRenameInput={handleRenameInput}
        onRenameFocus={handleRenameFocus}
        onRenameKeyDown={handleRenameKeyDown}
        onRenameBlur={handleRenameBlur}
      />
      {!editing ? (
        <>
          <ConversationSidebarRowTrailing
            status={status}
            statusLabel={statusLabel}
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
            isRunning={status === 'running'}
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
      variant="glass"
      side="right"
      align="start"
      sideOffset={6}
      delay={450}
      disabled={editing || menuOpen || dragging || isDraft}
      className={HOVER_CARD_POPUP_CLASS}
    >
      {rowContent}
    </SharedTooltipTrigger>
  );
});
