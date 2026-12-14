import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { PullRequestListRightPanel } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { PullRequestDetailView } from './pull-request-detail-view';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestListColumn } from './pull-request-list-column';
import { buildRightPanelLabels } from './pull-request-view-labels';
import { useLiveRefresh } from './use-live-refresh';

export interface PullRequestsWorkspaceProps {
  readonly onSelectPullRequestUrl?: (repoFullName: string, number: number) => void;
  readonly onClearSelectionUrl?: () => void;
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly onAddProject?: () => void;
  readonly isCompact?: boolean;
}

export const PullRequestsWorkspace = observer(function PullRequestsWorkspace({
  onSelectPullRequestUrl,
  onClearSelectionUrl,
  onOpenExternalUrl,
  onAddProject,
  isCompact = false,
}: PullRequestsWorkspaceProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const { layout, openTabs, rightPanelOpen, rightPanelMaximized, availability, visible } =
    service.model;

  const handleLiveRefresh = usePersistCallback(() => {
    if (availability !== 'ready' || service.model.list.refreshing || service.model.list.loading) {
      return false;
    }
    void service.refreshList();
    return true;
  });

  useLiveRefresh(handleLiveRefresh, {
    enabled: visible && availability === 'ready',
    key: 'pull-requests-list',
  });

  const rightPanelLabels = useMemo(() => buildRightPanelLabels(t), [t]);
  const activeTabId = service.model.activeTabId;
  const panelActive = rightPanelOpen && openTabs.length > 0;
  const maximizedAway = panelActive && rightPanelMaximized && !isCompact;

  const handleWidthCommit = usePersistCallback((width: number) => {
    service.updateLayout({ detailWidth: Math.round(width) });
  });
  const handleActivateTab = usePersistCallback((tabId: string) => {
    const target = openTabs.find((tab) => tab.id === tabId);
    void service.activateTab(tabId);
    if (target) {
      onSelectPullRequestUrl?.(target.fullName, target.number);
    }
  });
  const handleCloseTab = usePersistCallback((tabId: string) => {
    service.closeTab(tabId);
    if (service.model.openTabs.length === 0) {
      onClearSelectionUrl?.();
    } else if (service.model.selectedRef) {
      const next = service.model.selectedRef;
      onSelectPullRequestUrl?.(`${next.repo.owner}/${next.repo.repo}`, next.number);
    }
  });
  const handleCloseOtherTabs = usePersistCallback((tabId: string) => {
    service.closeOtherTabs(tabId);
    if (service.model.selectedRef) {
      const next = service.model.selectedRef;
      onSelectPullRequestUrl?.(`${next.repo.owner}/${next.repo.repo}`, next.number);
    }
  });
  const handleCloseTabsToRight = usePersistCallback((tabId: string) => {
    service.closeTabsToRight(tabId);
    if (service.model.selectedRef) {
      const next = service.model.selectedRef;
      onSelectPullRequestUrl?.(`${next.repo.owner}/${next.repo.repo}`, next.number);
    }
  });
  const handleCloseAllTabs = usePersistCallback(() => {
    service.closeAllTabs();
    onClearSelectionUrl?.();
  });
  const handleMoveTab = usePersistCallback(
    (sourceId: string, targetId: string, edge: 'left' | 'right') => {
      service.moveTab(sourceId, targetId, edge);
    },
  );
  const handleToggleMaximized = usePersistCallback(() => {
    service.toggleRightPanelMaximized();
  });
  const handleClosePanel = usePersistCallback(() => {
    service.closeRightPanel();
  });

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-background">
      <PullRequestListColumn
        maximizedAway={maximizedAway}
        showRightPanelControl={!(panelActive && !isCompact)}
        onSelectPullRequestUrl={onSelectPullRequestUrl}
        onOpenExternalUrl={onOpenExternalUrl}
        onAddProject={onAddProject}
      />
      <PullRequestListRightPanel
        open={panelActive}
        isCompact={isCompact}
        width={layout.detailWidth}
        maximized={rightPanelMaximized}
        tabs={openTabs}
        activeTabId={activeTabId}
        labels={rightPanelLabels}
        onWidthChange={handleWidthCommit}
        onActivateTab={handleActivateTab}
        onCloseTab={handleCloseTab}
        onCloseOtherTabs={handleCloseOtherTabs}
        onCloseTabsToRight={handleCloseTabsToRight}
        onCloseAllTabs={handleCloseAllTabs}
        onMoveTab={handleMoveTab}
        onToggleMaximized={handleToggleMaximized}
        onClosePanel={handleClosePanel}
      >
        <PullRequestDetailView onOpenExternalUrl={onOpenExternalUrl} />
      </PullRequestListRightPanel>
    </div>
  );
});
