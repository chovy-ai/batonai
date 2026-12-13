import { type CSSProperties, memo, type ReactNode, useMemo } from 'react';
import { RIGHT_PANEL_WIDTH_VAR, usePanelInlineSize } from '../../hooks/use-panel-inline-size';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { Sheet } from '../sheet/sheet';
import { SheetHeader } from '../sheet/sheet-header';
import { SheetPopup } from '../sheet/sheet-popup';
import { SheetTitle } from '../sheet/sheet-title';
import { RightPanelResizeHandle } from '../workspace-layout/right-panel-resize-handle';
import {
  PullRequestListTabBar,
  type PullRequestListTabBarLabels,
} from './pull-request-list-tab-bar';
import type { PullRequestListTabView } from './pull-request-list-tab-item';

export interface PullRequestListRightPanelLabels extends PullRequestListTabBarLabels {
  readonly panelTitle: string;
  readonly resizeLabel: string;
}

export interface PullRequestListRightPanelProps {
  readonly open: boolean;
  readonly isCompact: boolean;
  readonly width: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly maximized: boolean;
  readonly tabs: readonly PullRequestListTabView[];
  readonly activeTabId: string | null;
  readonly labels: PullRequestListRightPanelLabels;
  readonly onWidthChange: (width: number) => void;
  readonly onActivateTab: (tabId: string) => void;
  readonly onCloseTab: (tabId: string) => void;
  readonly onCloseOtherTabs: (tabId: string) => void;
  readonly onCloseTabsToRight: (tabId: string) => void;
  readonly onCloseAllTabs: () => void;
  readonly onMoveTab?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
  readonly onToggleMaximized: () => void;
  readonly onClosePanel: () => void;
  readonly children: ReactNode;
}

export const PullRequestListRightPanel = memo(function PullRequestListRightPanel({
  open,
  isCompact,
  width,
  minWidth = 420,
  maxWidth = 1200,
  maximized,
  tabs,
  activeTabId,
  labels,
  onWidthChange,
  onActivateTab,
  onCloseTab,
  onCloseOtherTabs,
  onCloseTabsToRight,
  onCloseAllTabs,
  onMoveTab,
  onToggleMaximized,
  onClosePanel,
  children,
}: PullRequestListRightPanelProps) {
  const inlineSize = usePanelInlineSize({
    enabled: open && !isCompact && !maximized,
    width,
    minWidth,
    maxWidth,
    siblingMinWidth: 320,
    maxViewportFraction: 0.78,
    onWidthCommit: onWidthChange,
  });

  const attachHost = usePersistCallback((node: HTMLElement | null) => {
    if (!node || isCompact) {
      return undefined;
    }
    return inlineSize.observeRow(node);
  });

  const handleSheetOpenChange = usePersistCallback((nextOpen: boolean) => {
    if (!nextOpen) {
      onClosePanel();
    }
  });

  const inlineStyle = useMemo<CSSProperties | undefined>(() => {
    if (isCompact || maximized) {
      return undefined;
    }
    return {
      [RIGHT_PANEL_WIDTH_VAR]: `${inlineSize.width}px`,
      width: `var(${RIGHT_PANEL_WIDTH_VAR})`,
    } as CSSProperties;
  }, [inlineSize.width, isCompact, maximized]);

  if (!open || tabs.length === 0) {
    return null;
  }

  const panelBody = (
    <div className="surface-grain flex h-full min-h-0 flex-col bg-background text-foreground">
      <PullRequestListTabBar
        tabs={tabs}
        activeTabId={activeTabId}
        isCompact={isCompact}
        maximized={maximized}
        labels={labels}
        onActivateTab={onActivateTab}
        onCloseTab={onCloseTab}
        onCloseOtherTabs={onCloseOtherTabs}
        onCloseTabsToRight={onCloseTabsToRight}
        onCloseAllTabs={onCloseAllTabs}
        onMoveTab={onMoveTab}
        onToggleMaximized={onToggleMaximized}
        onClosePanel={onClosePanel}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-right-panel-surface>
        {children}
      </div>
    </div>
  );

  if (isCompact) {
    return (
      <Sheet open={open} onOpenChange={handleSheetOpenChange}>
        <SheetPopup
          side="right"
          data-workspace-area="panel"
          showCloseButton={false}
          transitionDurationMs={200}
          className="w-[min(88vw,34rem)] min-w-80 max-w-full p-0"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{labels.panelTitle}</SheetTitle>
          </SheetHeader>
          {panelBody}
        </SheetPopup>
      </Sheet>
    );
  }

  return (
    <aside
      ref={attachHost}
      data-slot="workspace-right-panel"
      data-workspace-area="panel"
      data-open="true"
      data-maximized={maximized ? 'true' : 'false'}
      style={inlineStyle}
      className={cn(
        'surface-grain relative flex h-full min-h-0 min-w-0 max-w-full flex-col self-stretch bg-background',
        maximized ? 'flex-1' : 'shrink-0 border-l border-border',
      )}
    >
      {!maximized ? (
        <RightPanelResizeHandle
          handlers={inlineSize.handlers}
          label={labels.resizeLabel}
          valueNow={inlineSize.width}
          valueMin={inlineSize.minWidth}
          valueMax={inlineSize.maxWidth}
          onStepWidth={onWidthChange}
        />
      ) : null}
      {panelBody}
    </aside>
  );
});
