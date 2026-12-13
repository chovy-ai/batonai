import { memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Maximize2, Minimize2, PanelRight } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { ScrollArea } from '../scroll-area/scroll-area';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';
import type { PullRequestListTabView } from './pull-request-list-tab-item';
import { PullRequestListTabStrip } from './pull-request-list-tab-strip';

export interface PullRequestListTabBarLabels {
  readonly closeTab: string;
  readonly closeOthers: string;
  readonly closeToRight: string;
  readonly closeAll: string;
  readonly maximize: string;
  readonly restore: string;
  readonly closePanel: string;
}

export interface PullRequestListTabBarProps {
  readonly tabs: readonly PullRequestListTabView[];
  readonly activeTabId: string | null;
  readonly isCompact: boolean;
  readonly maximized: boolean;
  readonly labels: PullRequestListTabBarLabels;
  readonly onActivateTab: (tabId: string) => void;
  readonly onCloseTab: (tabId: string) => void;
  readonly onCloseOtherTabs: (tabId: string) => void;
  readonly onCloseTabsToRight: (tabId: string) => void;
  readonly onCloseAllTabs: () => void;
  readonly onMoveTab?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onToggleMaximized: () => void;
  readonly onClosePanel: () => void;
}

export const PullRequestListTabBar = memo(function PullRequestListTabBar({
  tabs,
  activeTabId,
  isCompact,
  maximized,
  labels,
  onActivateTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseTabsToRight,
  onCloseAllTabs,
  onMoveTab,
  onToggleMaximized,
  onClosePanel,
}: PullRequestListTabBarProps) {
  const [contextTarget, setContextTarget] = useState<{
    readonly tab: PullRequestListTabView;
    readonly x: number;
    readonly y: number;
  } | null>(null);

  const handleContextMenu = usePersistCallback(
    (tab: PullRequestListTabView, x: number, y: number) => {
      setContextTarget({ tab, x, y });
    },
  );
  const handleContextOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      setContextTarget(null);
    }
  });
  const handleCloseTarget = usePersistCallback(() => {
    if (contextTarget) {
      onCloseTab(contextTarget.tab.id);
      setContextTarget(null);
    }
  });
  const handleCloseOthers = usePersistCallback(() => {
    if (contextTarget) {
      onCloseOtherTabs(contextTarget.tab.id);
      setContextTarget(null);
    }
  });
  const handleCloseToRight = usePersistCallback(() => {
    if (contextTarget) {
      onCloseTabsToRight(contextTarget.tab.id);
      setContextTarget(null);
    }
  });
  const handleCloseAll = usePersistCallback(() => {
    onCloseAllTabs();
    setContextTarget(null);
  });

  const virtualAnchor = useMemo(
    () =>
      contextTarget
        ? { getBoundingClientRect: () => new DOMRect(contextTarget.x, contextTarget.y, 0, 0) }
        : null,
    [contextTarget],
  );
  const contextIndex = contextTarget
    ? tabs.findIndex((item) => item.id === contextTarget.tab.id)
    : -1;
  const maxLabel = maximized ? labels.restore : labels.maximize;

  return (
    <div
      data-slot="right-panel-tabbar"
      className={cn(
        'baton-drag-region flex h-(--baton-workspace-topbar-height) min-h-(--baton-workspace-topbar-height) shrink-0 items-center gap-1 pr-2.5 pl-2',
        maximized &&
          'group-data-[state=collapsed]/sidebar-wrapper:pl-[var(--baton-workspace-titlebar-content-left)]',
      )}
    >
      <ScrollArea
        radius="none"
        hideScrollbars
        scrollFade
        focusRing={false}
        className="h-full min-w-0 flex-1"
      >
        <PullRequestListTabStrip
          tabs={tabs}
          activeTabId={activeTabId}
          closeLabel={labels.closeTab}
          onActivate={onActivateTab}
          onClose={onCloseTab}
          onContextMenu={handleContextMenu}
          onMoveTab={onMoveTab}
        />
      </ScrollArea>
      <div className="flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]">
        {!isCompact ? (
          <SharedTooltipTrigger label={maxLabel} side="bottom">
            <Toggle
              variant="ghost"
              size="xs"
              pressed={maximized}
              aria-label={maxLabel}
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
        <SharedTooltipTrigger label={labels.closePanel} side="bottom">
          <Button
            variant="ghost-muted"
            size="icon-xs"
            data-right-panel-toggle=""
            aria-label={labels.closePanel}
            onClick={onClosePanel}
          >
            <PanelRight className="size-3.5" aria-hidden />
          </Button>
        </SharedTooltipTrigger>
      </div>
      {virtualAnchor ? (
        <Menu open onOpenChange={handleContextOpenChange}>
          <MenuPopup anchor={virtualAnchor} side="bottom" align="start">
            <MenuItem onClick={handleCloseTarget}>{labels.closeTab}</MenuItem>
            {tabs.length > 1 ? (
              <MenuItem onClick={handleCloseOthers}>{labels.closeOthers}</MenuItem>
            ) : null}
            {contextIndex >= 0 && contextIndex < tabs.length - 1 ? (
              <MenuItem onClick={handleCloseToRight}>{labels.closeToRight}</MenuItem>
            ) : null}
            <MenuSeparator />
            <MenuItem onClick={handleCloseAll}>{labels.closeAll}</MenuItem>
          </MenuPopup>
        </Menu>
      ) : null}
    </div>
  );
});
