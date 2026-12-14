import { memo } from 'react';
import { PullRequestListTabItem, type PullRequestListTabView } from './pull-request-list-tab-item';

export interface PullRequestListTabStripProps {
  readonly tabs: readonly PullRequestListTabView[];
  readonly activeTabId: string | null;
  readonly closeLabel: string;
  readonly onActivate: (tabId: string) => void;
  readonly onClose: (tabId: string) => void;
  readonly onContextMenu: (tab: PullRequestListTabView, clientX: number, clientY: number) => void;
  readonly onMoveTab?: (sourceId: string, targetId: string, edge: 'left' | 'right') => void;
}

export const PullRequestListTabStrip = memo(function PullRequestListTabStrip({
  tabs,
  activeTabId,
  closeLabel,
  onActivate,
  onClose,
  onContextMenu,
  onMoveTab,
}: PullRequestListTabStripProps) {
  return (
    <div className="flex h-full w-max min-w-full items-center gap-1">
      {tabs.map((tab) => (
        <PullRequestListTabItem
          key={tab.id}
          tab={tab}
          active={tab.id === activeTabId}
          closeLabel={closeLabel}
          onActivate={onActivate}
          onClose={onClose}
          onContextMenu={onContextMenu}
          onMoveTab={onMoveTab}
        />
      ))}
    </div>
  );
});
