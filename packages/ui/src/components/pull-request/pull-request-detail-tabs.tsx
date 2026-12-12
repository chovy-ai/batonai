import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';

export type PullRequestDetailTabId = 'summary' | 'timeline' | 'code';

export interface PullRequestDetailTabItem {
  readonly id: PullRequestDetailTabId;
  readonly label: string;
  readonly count?: number;
}

export interface PullRequestDetailTabsProps {
  readonly tabs: readonly PullRequestDetailTabItem[];
  readonly activeTab: PullRequestDetailTabId;
  readonly onChange: (tab: PullRequestDetailTabId) => void;
}

export const PullRequestDetailTabs = memo(function PullRequestDetailTabs({
  tabs,
  activeTab,
  onChange,
}: PullRequestDetailTabsProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.tab as PullRequestDetailTabId | undefined;
    if (id && id !== activeTab) {
      onChange(id);
    }
  });

  return (
    <div role="tablist" className="flex shrink-0 items-center gap-1 border-b border-border px-5">
      {tabs.map((tab) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-tab={tab.id}
            aria-selected={selected}
            onClick={handleClick}
            className={cn(
              'relative inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
              selected
                ? 'text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 ? (
              <span className="rounded-full bg-muted px-1.5 text-2xs text-muted-foreground tabular-nums">
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
});
