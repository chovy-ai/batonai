import { type KeyboardEvent, memo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, PanelRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { ScrollArea } from '../scroll-area/scroll-area';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import {
  type RightPanelContextTarget,
  RightPanelTabContextMenu,
} from './right-panel-tab-context-menu';
import { RightPanelTabStrip } from './right-panel-tab-strip';
import type {
  RightPanelContextAction,
  RightPanelCreateAction,
  RightPanelCreateKind,
  RightPanelSurfaceTab,
  WorkspaceRightPanelLabels,
} from './right-panel-types';
import { useTabBarScroll } from './use-tab-bar-scroll';

export interface RightPanelTabBarProps {
  readonly surfaces: readonly RightPanelSurfaceTab[];
  readonly activeSurfaceId: string | null;
  readonly selectedIds: readonly string[];
  readonly createActions: readonly RightPanelCreateAction[];
  readonly addMenuOpen: boolean;
  readonly isCompact: boolean;
  readonly maximized: boolean;
  readonly showTrafficLightInset?: boolean;
  readonly labels: WorkspaceRightPanelLabels;
  readonly onAddMenuOpenChange: (open: boolean) => void;
  readonly onActivateSurface: (surfaceId: string, shiftKey: boolean) => void;
  readonly onCloseSurface: (surfaceId: string) => void;
  readonly onCreateSurface: (kind: RightPanelCreateKind) => void;
  readonly onContextAction: (surfaceId: string, action: RightPanelContextAction) => void;
  readonly onMoveSurface?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onClearSelection: () => void;
  readonly onToggleMaximized: () => void;
  readonly onClosePanel: () => void;
}

export const RightPanelTabBar = memo(function RightPanelTabBar(props: RightPanelTabBarProps) {
  const {
    surfaces,
    activeSurfaceId,
    selectedIds,
    createActions,
    addMenuOpen,
    isCompact,
    maximized,
    labels,
    onAddMenuOpenChange,
    onActivateSurface,
    onCloseSurface,
    onCreateSurface,
    onContextAction,
    onMoveSurface,
    onClearSelection,
    onToggleMaximized,
    onClosePanel,
  } = props;

  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const { scrollState, scrollLeft, scrollRight } = useTabBarScroll(
    scrollRootRef,
    surfaces.length,
    activeSurfaceId,
  );
  const [contextTarget, setContextTarget] = useState<RightPanelContextTarget | null>(null);

  const handleContextMenu = usePersistCallback(
    (surface: RightPanelSurfaceTab, clientX: number, clientY: number) => {
      setContextTarget({ surface, x: clientX, y: clientY });
    },
  );
  const handleCloseContextMenu = usePersistCallback(() => setContextTarget(null));
  const handleTabListKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (selectedIds.length > 0 && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      onClearSelection();
    }
  });

  const contextIndex = contextTarget
    ? surfaces.findIndex((item) => item.id === contextTarget.surface.id)
    : -1;
  const maxTooltip = maximized
    ? (labels.restoreTooltip ?? labels.restore)
    : (labels.maximizeTooltip ?? labels.maximize);
  const maxAriaLabel = maximized ? labels.restore : labels.maximize;
  const leftLabel = labels.scrollTabsLeft ?? 'Scroll tabs left';
  const rightLabel = labels.scrollTabsRight ?? 'Scroll tabs right';

  return (
    <div
      data-slot="right-panel-tabbar"
      className={cn(
        'baton-drag-region flex h-(--baton-workspace-topbar-height) min-h-(--baton-workspace-topbar-height) shrink-0 items-center gap-1 border-b border-border/60 pr-2.5 pl-2',
        maximized &&
          'group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]',
      )}
    >
      <ScrollArea
        ref={scrollRootRef}
        radius="none"
        hideScrollbars
        scrollFade
        focusRing={false}
        onKeyDown={handleTabListKeyDown}
        className={cn('min-w-0 flex-1', scrollState.hasOverflow && '[-webkit-app-region:no-drag]')}
      >
        <RightPanelTabStrip
          surfaces={surfaces}
          activeSurfaceId={activeSurfaceId}
          selectedIds={selectedIds}
          createActions={createActions}
          addMenuOpen={addMenuOpen}
          addTriggerLabel={labels.addSurface ?? 'Add panel surface'}
          closeTabLabel={labels.closeTab ?? labels.close}
          onAddMenuOpenChange={onAddMenuOpenChange}
          onActivateSurface={onActivateSurface}
          onCloseSurface={onCloseSurface}
          onCreateSurface={onCreateSurface}
          onContextMenu={handleContextMenu}
          onMoveSurface={onMoveSurface}
        />
      </ScrollArea>
      {scrollState.hasOverflow ? (
        <div className="flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]">
          <SharedTooltipTrigger label={leftLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={!scrollState.canScrollLeft}
              aria-label={leftLabel}
              onClick={scrollLeft}
            >
              <ChevronLeft className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
          <SharedTooltipTrigger label={rightLabel} side="bottom">
            <Button
              variant="ghost"
              size="icon-xs"
              disabled={!scrollState.canScrollRight}
              aria-label={rightLabel}
              onClick={scrollRight}
            >
              <ChevronRight className="size-3.5" aria-hidden />
            </Button>
          </SharedTooltipTrigger>
        </div>
      ) : null}
      <div className="flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]">
        {!isCompact ? (
          <SharedTooltipTrigger label={maxTooltip} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={maximized}
              aria-label={maxAriaLabel}
              onPressedChange={onToggleMaximized}
            >
              {maximized ? (
                <Minimize2 className="size-3.5" aria-hidden />
              ) : (
                <Maximize2 className="size-3.5" aria-hidden />
              )}
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
        <SharedTooltipTrigger label={labels.closeTooltip ?? labels.close} side="bottom">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            data-right-panel-toggle=""
            aria-label={labels.close}
            onClick={onClosePanel}
          >
            <PanelRight className="size-3.5" aria-hidden />
          </Button>
        </SharedTooltipTrigger>
      </div>
      <RightPanelTabContextMenu
        target={contextTarget}
        surfaceCount={surfaces.length}
        hasRightNeighbors={contextIndex >= 0 && contextIndex < surfaces.length - 1}
        selectedCount={selectedIds.length}
        labels={labels}
        onCloseMenu={handleCloseContextMenu}
        onAction={onContextAction}
      />
    </div>
  );
});
