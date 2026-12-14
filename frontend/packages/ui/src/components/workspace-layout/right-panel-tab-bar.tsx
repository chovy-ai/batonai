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
import {
  type RightPanelSurfaceTab,
  type RightPanelTabBarProps,
  resolveTabBarLabels,
} from './right-panel-types';
import { useTabBarScroll } from './use-tab-bar-scroll';

export type { RightPanelTabBarProps };

function tabBarClassName(isCompact: boolean, maximized: boolean, showTrafficLightInset: boolean) {
  const maximizedInset = showTrafficLightInset
    ? 'pl-[var(--baton-workspace-titlebar-content-left,var(--desktop-window-controls-inset,84px))]'
    : 'group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]';
  return cn(
    'flex h-(--baton-workspace-topbar-height) min-h-(--baton-workspace-topbar-height) shrink-0 items-center gap-1 pr-3 pl-2',
    !isCompact && 'baton-drag-region',
    maximized && maximizedInset,
  );
}

export const RightPanelTabBar = memo(function RightPanelTabBar(props: RightPanelTabBarProps) {
  const { surfaces, activeSurfaceId, selectedIds, isCompact, maximized, labels } = props;
  const showTrafficLightInset = props.showTrafficLightInset ?? false;

  const stripRef = useRef<HTMLDivElement | null>(null);
  const scrollRootRef = useRef<HTMLDivElement | null>(null);
  const { scrollState, scrollLeft, scrollRight } = useTabBarScroll(
    stripRef,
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
  const handleDragStartTab = usePersistCallback((surfaceId: string) => {
    if (selectedIds.length > 0 && !selectedIds.includes(surfaceId)) {
      props.onClearSelection();
    }
  });
  const handleTabListKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (selectedIds.length > 0 && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      event.stopPropagation();
      props.onClearSelection();
    }
  });

  const contextIndex = contextTarget
    ? surfaces.findIndex((item) => item.id === contextTarget.surface.id)
    : -1;
  const isTargetSelected = Boolean(contextTarget && selectedIds.includes(contextTarget.surface.id));
  const text = resolveTabBarLabels(maximized, labels);

  return (
    <div
      data-slot="right-panel-tabbar"
      className={tabBarClassName(isCompact, maximized, showTrafficLightInset)}
    >
      <div ref={stripRef} className="flex h-full min-w-0 flex-1 items-center gap-1">
        <ScrollArea
          ref={scrollRootRef}
          radius="none"
          hideScrollbars
          scrollFade
          focusRing={false}
          data-right-panel-tab-list=""
          data-drag-region-clipped-no-drag={scrollState.hasOverflow ? '' : undefined}
          onKeyDown={handleTabListKeyDown}
          className={cn(
            'min-w-0 flex-1',
            scrollState.hasOverflow && '[-webkit-app-region:no-drag]',
          )}
        >
          <RightPanelTabStrip
            surfaces={surfaces}
            activeSurfaceId={activeSurfaceId}
            selectedIds={selectedIds}
            createActions={props.createActions}
            addMenuOpen={props.addMenuOpen}
            addTriggerRef={props.addTriggerRef}
            addTriggerLabel={text.addLabel}
            addTriggerTooltip={labels.addSurfaceTooltip}
            closeTabLabel={text.closeTabLabel}
            onAddMenuOpenChange={props.onAddMenuOpenChange}
            onActivateSurface={props.onActivateSurface}
            onCloseSurface={props.onCloseSurface}
            onKeepOpenSurface={props.onKeepOpenSurface}
            onCreateSurface={props.onCreateSurface}
            onContextMenu={handleContextMenu}
            onMoveSurface={props.onMoveSurface}
            onDragStartTab={handleDragStartTab}
          />
        </ScrollArea>
        {scrollState.hasOverflow ? (
          <fieldset
            aria-label={text.scrollGroupLabel}
            className="m-0 flex shrink-0 items-center gap-0.5 border-0 p-0 [-webkit-app-region:no-drag]"
          >
            <SharedTooltipTrigger label={text.leftLabel} side="bottom">
              <span className="inline-flex">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={!scrollState.canScrollLeft}
                  aria-label={text.leftLabel}
                  onClick={scrollLeft}
                >
                  <ChevronLeft className="size-3.5" aria-hidden />
                </Button>
              </span>
            </SharedTooltipTrigger>
            <SharedTooltipTrigger label={text.rightLabel} side="bottom">
              <span className="inline-flex">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  disabled={!scrollState.canScrollRight}
                  aria-label={text.rightLabel}
                  onClick={scrollRight}
                >
                  <ChevronRight className="size-3.5" aria-hidden />
                </Button>
              </span>
            </SharedTooltipTrigger>
          </fieldset>
        ) : null}
      </div>
      <div className="flex h-full shrink-0 items-center gap-1 [-webkit-app-region:no-drag]">
        {!isCompact ? (
          <SharedTooltipTrigger label={text.maxTooltip} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={maximized}
              aria-label={text.maxAriaLabel}
              onPressedChange={props.onToggleMaximized}
            >
              {maximized ? (
                <Minimize2 className="size-4" aria-hidden />
              ) : (
                <Maximize2 className="size-4" aria-hidden />
              )}
            </Toggle>
          </SharedTooltipTrigger>
        ) : null}
        <SharedTooltipTrigger label={text.closeTooltip} side="bottom">
          <Toggle
            variant="ghost"
            size="sm"
            pressed
            data-right-panel-toggle=""
            aria-label={labels.close}
            onPressedChange={props.onClosePanel}
          >
            <PanelRight className="size-4" aria-hidden />
          </Toggle>
        </SharedTooltipTrigger>
      </div>
      <RightPanelTabContextMenu
        target={contextTarget}
        surfaceCount={surfaces.length}
        hasRightNeighbors={contextIndex >= 0 && contextIndex < surfaces.length - 1}
        isTargetSelected={isTargetSelected}
        selectedCount={selectedIds.length}
        labels={labels}
        onCloseMenu={handleCloseContextMenu}
        onAction={props.onContextAction}
      />
    </div>
  );
});
