import { memo } from 'react';
import { useMediaQuery } from '../../hooks/use-media-query';
import { cn } from '../../lib/cn';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import { Sheet } from '../sheet/sheet';
import { SheetHeader } from '../sheet/sheet-header';
import { SheetPopup } from '../sheet/sheet-popup';
import { SheetTitle } from '../sheet/sheet-title';
import { RightPanelEmptyState } from './right-panel-empty-state';
import { RightPanelResizeHandle } from './right-panel-resize-handle';
import { RightPanelTabBar } from './right-panel-tab-bar';
import type {
  RightPanelCreateAction,
  WorkspaceRightPanelLabels,
  WorkspaceRightPanelProps,
  WorkspaceRightPanelTab,
} from './right-panel-types';
import { useWorkspaceRightPanel } from './use-workspace-right-panel';

export type { WorkspaceRightPanelLabels, WorkspaceRightPanelProps, WorkspaceRightPanelTab };

const EMPTY_CREATE_ACTIONS: readonly RightPanelCreateAction[] = [];

export const WorkspaceRightPanel = memo(function WorkspaceRightPanel(
  props: WorkspaceRightPanelProps,
) {
  const {
    open,
    width,
    minWidth = 360,
    maxWidth,
    maximized = false,
    showTrafficLightInset = false,
    labels,
    onClose,
    onWidthChange,
    onToggleMaximized,
    surfaces,
    activeSurfaceId,
    createActions = EMPTY_CREATE_ACTIONS,
    addMenuRequestId = 0,
    onActivateSurface,
    onCloseSurface,
    onCreateSurface,
    onContextAction,
    onMoveSurface,
    onSelectedIdsChange,
    children,
    activeTab,
    onSelectTab,
    subtasksContent,
  } = props;

  const isCompact = useMediaQuery({ max: 980 });
  const state = useWorkspaceRightPanel({
    open,
    isCompact,
    width,
    minWidth,
    maxWidth,
    maximized,
    labels,
    surfaces,
    activeSurfaceId,
    addMenuRequestId,
    activeTab,
    onSelectTab,
    onClose,
    onWidthChange,
    onActivateSurface,
    onCloseSurface,
    onCreateSurface,
    onContextAction,
    onSelectedIdsChange,
  });

  const panelBody = (
    <div className="surface-grain flex h-full min-h-0 flex-col bg-background text-foreground">
      <RightPanelTabBar
        surfaces={state.effectiveSurfaces}
        activeSurfaceId={state.effectiveActiveId}
        selectedIds={state.selectedIds}
        createActions={createActions}
        addMenuOpen={state.addMenuOpen}
        addTriggerRef={state.addTriggerRef}
        isCompact={isCompact}
        maximized={maximized}
        showTrafficLightInset={showTrafficLightInset}
        labels={labels}
        onAddMenuOpenChange={state.setAddMenuOpen}
        onActivateSurface={state.handleActivate}
        onCloseSurface={state.handleCloseSurface}
        onKeepOpenSurface={state.handleKeepOpen}
        onCreateSurface={state.handleCreateSurface}
        onContextAction={state.handleContextAction}
        onMoveSurface={onMoveSurface}
        onClearSelection={state.handleClearSelection}
        onToggleMaximized={onToggleMaximized}
        onClosePanel={onClose}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-right-panel-surface>
        {state.isDynamic ? (
          state.effectiveActiveId === null ? (
            <RightPanelEmptyState
              active={open}
              title={labels.emptyStateTitle ?? 'Open a surface'}
              actions={createActions}
              onSelectAction={state.handleCreateSurface}
            />
          ) : (
            children
          )
        ) : state.effectiveActiveId === 'subtasks' && subtasksContent ? (
          subtasksContent
        ) : (
          <Empty className="h-full">
            <EmptyTitle>{labels.placeholderTitle}</EmptyTitle>
            <EmptyDescription>{labels.placeholderDescription}</EmptyDescription>
          </Empty>
        )}
      </div>
    </div>
  );

  if (isCompact) {
    return (
      <Sheet open={open} onOpenChange={state.handleSheetOpenChange}>
        <SheetPopup
          side="right"
          data-workspace-area="panel"
          data-preview-panel-mode="sheet"
          showCloseButton={false}
          keepMounted
          transitionDurationMs={200}
          className="w-[min(42vw,28rem)] min-w-80 max-w-[28rem] p-0 max-[760px]:w-[min(88vw,24rem)] max-[760px]:min-w-0 wco:mt-(--baton-workspace-topbar-height) wco:h-[calc(100%-var(--baton-workspace-topbar-height))] wco:max-h-[calc(100%-var(--baton-workspace-topbar-height))]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{labels.panelTitle ?? 'Workspace panel'}</SheetTitle>
          </SheetHeader>
          {panelBody}
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <aside
      ref={state.attachHost}
      data-slot="workspace-right-panel"
      data-workspace-area="panel"
      data-preview-panel-mode="inline"
      data-open={open ? 'true' : 'false'}
      data-maximized={maximized ? 'true' : 'false'}
      onFocus={state.handleHostFocus}
      onBlur={state.handleHostBlur}
      style={state.inlineStyle}
      className={cn(
        'surface-grain relative flex h-full min-h-0 min-w-0 max-w-full flex-col self-stretch bg-background motion-safe:transition-[width] motion-safe:duration-200 motion-safe:ease-out',
        maximized ? 'flex-1' : open ? 'shrink-0 border-l border-border' : 'shrink-0',
        open && 'starting:w-0!',
        !open && 'pointer-events-none',
      )}
    >
      {open && !maximized ? (
        <RightPanelResizeHandle
          handlers={state.inlineSize.handlers}
          label={labels.resize}
          valueNow={state.inlineSize.width}
          valueMin={state.inlineSize.minWidth}
          valueMax={state.inlineSize.maxWidth}
          onStepWidth={onWidthChange}
        />
      ) : null}
      <div className={cn('h-full min-h-0 w-full overflow-clip', !maximized && 'flex justify-end')}>
        <div
          className={cn('flex h-full min-h-0 min-w-0 flex-col', !maximized ? 'shrink-0' : 'w-full')}
          style={state.anchoredInnerStyle}
        >
          {panelBody}
        </div>
      </div>
    </aside>
  );
});
