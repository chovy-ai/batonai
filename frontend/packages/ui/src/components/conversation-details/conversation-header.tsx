import { memo } from 'react';
import { ConversationHeaderBreadcrumb } from './conversation-header-breadcrumb';
import { useConversationHeaderState } from './conversation-header-helpers';
import { ConversationHeaderMenu } from './conversation-header-menu';
import type {
  ConversationHeaderLabels,
  ConversationHeaderProps,
  ParentConversationLink,
} from './conversation-header-types';
import { PanelLayoutControls } from './panel-layout-controls';

export type { ConversationHeaderLabels, ConversationHeaderProps, ParentConversationLink };

export const ConversationHeader = memo(function ConversationHeader(props: ConversationHeaderProps) {
  const { projectTitle, parentConversation, title, showTitle = true, canMutate, labels } = props;
  const state = useConversationHeaderState(props);

  return (
    <header
      ref={state.headerRef}
      data-slot="conversation-header"
      className="baton-drag-region flex h-(--baton-workspace-topbar-height) min-h-(--baton-workspace-topbar-height) max-h-(--baton-workspace-topbar-height) shrink-0 items-center justify-between gap-2 pl-(--baton-workspace-gutter-start) pr-(--baton-workspace-gutter-end) wco:pr-(--baton-workspace-native-controls-inset) group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]"
    >
      <div
        ref={state.breadcrumbContainerRef}
        className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3"
      >
        {props.leadingSlot}
        {showTitle || projectTitle ? (
          <ConversationHeaderBreadcrumb
            projectTitle={projectTitle}
            projectIconDataUrl={props.projectIconDataUrl}
            parentConversation={parentConversation}
            collapseParentTitle={state.collapseParentTitle}
            title={title}
            showTitle={showTitle}
            canMutate={canMutate}
            editing={state.editing}
            menuOpen={state.menuOpen}
            titleButtonRef={state.titleButtonRef}
            labels={labels}
            onNewInProject={props.onNewInProject}
            onOpenParent={state.handleOpenParent}
            onTitleClick={state.handleTitleClick}
            onTitleDoubleClick={state.handleTitleDoubleClick}
            onRenameBlur={state.handleRenameBlur}
            onRenameFocus={state.handleRenameFocus}
            onRenameKeyDown={state.handleRenameKeyDown}
          />
        ) : null}
      </div>
      <div className="flex h-full shrink-0 items-center gap-1">
        {props.navigatorSlot}
        <PanelLayoutControls
          detailsOpen={props.detailsOpen}
          detailsPresentation={props.detailsPresentation}
          detailsPopoverHandle={props.detailsPopoverHandle}
          showDetailsControl={props.showDetailsControl ?? true}
          showRightPanelControl={props.showRightPanelControl ?? true}
          rightPanelOpen={props.rightPanelOpen}
          rightPanelMaximized={props.rightPanelMaximized}
          rightPanelAvailable={props.rightPanelAvailable}
          labels={labels}
          onToggleDetails={props.onToggleDetails}
          onToggleRightPanel={props.onToggleRightPanel}
          onToggleRightPanelMaximized={props.onToggleRightPanelMaximized}
        />
      </div>
      {canMutate ? (
        <ConversationHeaderMenu
          open={state.menuOpen}
          anchorPoint={state.menuAnchor}
          pinned={props.pinned}
          archived={props.archived}
          isRunning={props.isRunning}
          cwd={props.cwd}
          conversationId={props.conversationId}
          pinShortcutLabel={props.pinShortcutLabel}
          labels={labels}
          onOpenChange={state.setMenuOpen}
          onStartRename={state.startRename}
          onFork={props.onFork}
          onCompact={props.onCompact}
          onTogglePin={props.onTogglePin}
          onToggleArchive={props.onToggleArchive}
          onDelete={props.onDelete}
        />
      ) : null}
    </header>
  );
});
