import { memo, type ReactNode } from 'react';
import {
  PullRequestDetailTabBar,
  type PullRequestDetailTabId,
  type PullRequestDetailTabItem,
} from './pull-request-detail-tab-bar';

export type { PullRequestDetailTabId, PullRequestDetailTabItem };

export interface PullRequestDetailTabsProps {
  readonly tabs: readonly PullRequestDetailTabItem[];
  readonly activeTab: PullRequestDetailTabId;
  readonly ariaLabel?: string;
  readonly rightSlot?: ReactNode;
  readonly children?: ReactNode;
  readonly onChange: (tab: PullRequestDetailTabId) => void;
  readonly onTabIntent?: (tab: PullRequestDetailTabId) => void;
}

export const PullRequestDetailTabs = memo(function PullRequestDetailTabs({
  tabs,
  activeTab,
  ariaLabel,
  rightSlot,
  children,
  onChange,
  onTabIntent,
}: PullRequestDetailTabsProps) {
  return (
    <PullRequestDetailTabBar
      tabs={tabs}
      value={activeTab}
      ariaLabel={ariaLabel}
      rightSlot={rightSlot}
      onValueChange={onChange}
      onTabIntent={onTabIntent}
    >
      {children}
    </PullRequestDetailTabBar>
  );
});
