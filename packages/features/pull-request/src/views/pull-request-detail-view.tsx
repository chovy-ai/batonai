import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestDetailSkeleton,
  type PullRequestDetailTabId,
  type PullRequestDetailTabItem,
  PullRequestDetailTabs,
  PullRequestUnavailable,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { PullRequestDetailHeader } from './pull-request-detail-header';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestDetailViewProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestDetailView = observer(function PullRequestDetailView({
  onOpenExternalUrl,
}: PullRequestDetailViewProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;

  const handleRefresh = usePersistCallback(() => {
    void service.refreshDetail();
  });

  const handleTabChange = usePersistCallback((tab: PullRequestDetailTabId) => {
    service.setActiveTab(tab);
  });

  const summaryCount = detail ? detail.conversationItems.length : 0;
  const timelineCount = detail ? detail.timelineItems.length : 0;
  const filesCount = detail ? detail.files.length : 0;

  const tabs = useMemo<PullRequestDetailTabItem[]>(
    () => [
      { id: 'summary', label: t('tabSummary'), count: summaryCount },
      { id: 'timeline', label: t('tabTimeline'), count: timelineCount },
      { id: 'code', label: t('tabCode'), count: filesCount },
    ],
    [filesCount, summaryCount, t, timelineCount],
  );

  if (!detail) {
    return (
      <section className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
        <p className="text-sm font-medium text-foreground">{t('selectPromptTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('selectPromptDescription')}</p>
      </section>
    );
  }

  if (detail.loading && !detail.pullRequest) {
    return <PullRequestDetailSkeleton label={t('loadingDetail')} />;
  }

  if (detail.error && !detail.pullRequest) {
    return (
      <PullRequestUnavailable
        title={t('detailErrorTitle')}
        description={detail.error}
        retryLabel={t('refresh')}
        refreshing={detail.refreshing}
        onRetry={handleRefresh}
      />
    );
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
      <PullRequestDetailHeader onOpenExternalUrl={onOpenExternalUrl} />
      <PullRequestDetailTabs tabs={tabs} activeTab={detail.activeTab} onChange={handleTabChange} />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {detail.activeTab === 'summary' ? (
          <div className="flex-1 overflow-y-auto p-5 text-xs text-muted-foreground">
            {detail.pullRequest?.body || t('noDescription')}
          </div>
        ) : detail.activeTab === 'timeline' ? (
          <div className="flex-1 overflow-y-auto p-5 text-xs text-muted-foreground">
            {t('tabTimeline')} ({detail.timelineItems.length})
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 text-xs text-muted-foreground">
            {t('codeFilesHeading')} ({detail.files.length})
          </div>
        )}
      </div>
    </section>
  );
});
