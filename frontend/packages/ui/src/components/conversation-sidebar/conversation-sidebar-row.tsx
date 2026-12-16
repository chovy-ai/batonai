import { memo, useMemo, useRef } from 'react';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { ConversationHoverCard } from './conversation-hover-card';
import { ConversationSidebarCard } from './conversation-sidebar-card';
import { ConversationSidebarRowBody } from './conversation-sidebar-row-body';
import { ConversationSidebarRowMenu } from './conversation-sidebar-row-menu';
import { ConversationSidebarRowTrailing } from './conversation-sidebar-row-trailing';
import {
  type ConversationSidebarRowProps,
  normalizeRowFlags,
  resolveRowStatusLabel,
  resolveSidebarRowSurfaceClass,
} from './conversation-sidebar-row-types';
import { useSidebarRowDrag } from './use-sidebar-row-drag';
import { useSidebarRowHandlers } from './use-sidebar-row-handlers';

export type {
  ConversationRowStatus,
  ConversationSidebarRowLabels,
  ConversationSidebarRowProps,
  ConversationSidebarRowVariant,
} from './conversation-sidebar-row-types';

const HOVER_CARD_POPUP_CLASS = 'max-w-80 text-left whitespace-normal';

export const ConversationSidebarRow = memo(function ConversationSidebarRow(
  props: ConversationSidebarRowProps,
) {
  const { id, title, preview, labels, status } = props;
  const flags = normalizeRowFlags(props);
  const isCard = flags.variant === 'card';
  const rowRef = useRef<HTMLDivElement | null>(null);
  const dragging = useSidebarRowDrag(rowRef, {
    id,
    pinned: flags.pinned,
    archived: flags.archived,
    enabled: flags.draggableEnabled && !flags.isDraft && !flags.editing,
  });
  const handlers = useSidebarRowHandlers(props, flags);
  const displayTitle = title.trim() || labels.untitled;
  const statusLabel = resolveRowStatusLabel(status, labels);
  const shouldRecede = status === 'ready' && !props.active && !flags.hasUnsentDraft;

  const hoverCard = useMemo(
    () => (
      <ConversationHoverCard
        title={displayTitle}
        projectTitle={props.projectTitle}
        projectIconDataUrl={props.projectIconDataUrl}
        cwd={props.cwd}
        provider={props.provider}
        backgroundTasks={props.backgroundTasks}
        backgroundTasksLabel={labels.backgroundTasksCount}
        status={status}
        statusLabel={statusLabel}
        preview={preview}
      />
    ),
    [
      displayTitle,
      labels.backgroundTasksCount,
      preview,
      props.backgroundTasks,
      props.cwd,
      props.projectIconDataUrl,
      props.projectTitle,
      props.provider,
      status,
      statusLabel,
    ],
  );

  const trailing = (
    <ConversationSidebarRowTrailing
      status={status}
      statusLabel={statusLabel}
      variant={flags.variant}
      pinned={flags.pinned}
      archived={flags.archived}
      isDraft={flags.isDraft}
      menuOpen={handlers.menuOpen}
      timestamp={props.timestamp}
      runningDuration={props.runningDuration}
      jumpIndex={props.jumpIndex}
      showJumpHints={flags.showJumpHints}
      unpinLabel={labels.unpin}
      archiveLabel={labels.archive}
      restoreLabel={labels.restore}
      onQuickUnpin={props.onTogglePin ? handlers.handleQuickUnpin : undefined}
      onQuickArchive={props.onToggleArchive ? handlers.handleQuickArchive : undefined}
    />
  );

  const sharedInput = {
    displayTitle,
    projectTitle: props.projectTitle,
    projectIconDataUrl: props.projectIconDataUrl,
    provider: props.provider,
    backgroundTasks: props.backgroundTasks,
    status,
    active: props.active,
    hasUnsentDraft: flags.hasUnsentDraft,
    editing: flags.editing,
    editingValue: flags.editingValue,
    renameAriaLabel: labels.rename,
    onSelect: handlers.handleSelect,
    onDoubleClick: handlers.handleDoubleClick,
    onContextMenu: handlers.handleContextMenu,
    onKeyDown: handlers.handleRowKeyDown,
    onRenameInput: handlers.handleRenameInput,
    onRenameFocus: handlers.handleRenameFocus,
    onRenameKeyDown: handlers.handleRenameKeyDown,
    onRenameBlur: handlers.handleRenameBlur,
  };

  const rowSurfaceClass = resolveSidebarRowSurfaceClass({
    variant: flags.variant,
    inFolder: flags.inFolder,
    active: props.active,
    hasUnsentDraft: flags.hasUnsentDraft,
    shouldRecede,
    dragging,
  });

  const rowContent = (
    <div
      ref={rowRef}
      data-slot="conversation-sidebar-row"
      data-variant={flags.variant}
      data-active={props.active || undefined}
      data-archived={flags.archived || undefined}
      data-status={status}
      data-dragging={dragging || undefined}
      className={rowSurfaceClass}
    >
      {isCard ? (
        <ConversationSidebarCard
          {...sharedInput}
          environmentLabel={props.environmentLabel}
          cwd={props.cwd}
          pinned={flags.pinned}
          unpinLabel={labels.unpin}
          trailing={trailing}
          onQuickUnpin={props.onTogglePin ? handlers.handleQuickUnpin : undefined}
        />
      ) : (
        <>
          <ConversationSidebarRowBody
            {...sharedInput}
            preview={flags.variant === 'slim' ? undefined : preview}
            provider={flags.variant === 'slim' ? undefined : props.provider}
            archived={flags.archived}
            inFolder={flags.inFolder}
          />
          {!flags.editing ? trailing : null}
        </>
      )}
      {!flags.editing ? (
        <ConversationSidebarRowMenu
          id={id}
          pinned={flags.pinned}
          archived={flags.archived}
          isDraft={flags.isDraft}
          isRunning={status === 'running'}
          contextOnly={isCard}
          open={handlers.menuOpen}
          anchorPosition={handlers.menuPos}
          labels={labels}
          onOpenChange={handlers.handleMenuOpenChange}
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
      disabled={flags.editing || handlers.menuOpen || dragging || flags.isDraft}
      className={HOVER_CARD_POPUP_CLASS}
    >
      {rowContent}
    </SharedTooltipTrigger>
  );
});
