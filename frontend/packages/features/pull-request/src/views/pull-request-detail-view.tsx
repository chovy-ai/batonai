import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestDetailSkeleton,
  type PullRequestDetailTabId,
  type PullRequestDetailTabItem,
  PullRequestUnavailable,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { PullRequestCodeTab } from './pull-request-code-tab';
import { PullRequestComposer } from './pull-request-composer';
import { PullRequestDetailHeader } from './pull-request-detail-header';
import {
  findPullRequestDetailSeed,
  usePullRequestDetailShell,
} from './pull-request-detail-view-hooks';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestSummaryTab } from './pull-request-summary-tab';
import { PullRequestTimelineTab } from './pull-request-timeline-tab';
import { buildDetailHeaderLabels } from './pull-request-view-labels';

export interface PullRequestDetailViewProps {
  readonly onOpenExternalUrl?: (url: string) => void;
  readonly onBack?: () => void;
}

export const PullRequestDetailView = observer(function PullRequestDetailView({
  onOpenExternalUrl,
  onBack,
}: PullRequestDetailViewProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const detail = service.model.activeDetail;
  const activeTab = detail?.activeTab ?? 'summary';

  const shell = usePullRequestDetailShell(detail?.prKey ?? '', activeTab);

  const handleRefresh = usePersistCallback(() => {
    void service.refreshDetail();
  });

  const handleTabChange = usePersistCallback((tab: PullRequestDetailTabId) => {
    service.setActiveTab(tab);
  });

  const handleFinishReview = usePersistCallback(() => {
    service.requestOpenReviewComposer();
  });

  const tabs = useMemo<PullRequestDetailTabItem[]>(
    () => [
      { id: 'summary', label: t('tabSummary') },
      { id: 'timeline', label: t('tabTimeline') },
      { id: 'code', label: t('tabCode') },
    ],
    [t],
  );

  const skeletonLabels = useMemo(() => buildDetailHeaderLabels(t).skeleton, [t]);

  if (!detail) {
    return (
      <section className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
        <p className="text-sm font-medium text-foreground">{t('selectPromptTitle')}</p>
        <p className="text-xs text-muted-foreground">{t('selectPromptDescription')}</p>
      </section>
    );
  }

  if (detail.loading && !detail.pullRequest) {
    return (
      <PullRequestDetailSkeleton
        seed={findPullRequestDetailSeed(service.model)}
        number={detail.ref.number}
        locale={locale}
        tabs={tabs}
        activeTab={activeTab}
        labels={skeletonLabels}
        onBack={onBack}
        onOpenUrl={onOpenExternalUrl}
      />
    );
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
    <section className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-background">
      <PullRequestDetailHeader
        tabs={tabs}
        activeTab={activeTab}
        condensed={shell.condensed}
        condensedRowRef={shell.condensedRowRef}
        foldRef={shell.foldRef}
        onTabChange={handleTabChange}
        onTabIntent={shell.handleTabIntent}
        onBack={onBack}
        onFinishReview={handleFinishReview}
        onOpenExternalUrl={onOpenExternalUrl}
      />
      <div
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        onScrollCapture={shell.handleScrollCapture}
      >
        {shell.mountedTabs.has('summary') ? (
          <div
            className={
              activeTab === 'summary'
                ? 'absolute inset-0 flex flex-col'
                : 'invisible absolute inset-0 flex flex-col'
            }
          >
            <PullRequestSummaryTab onOpenExternalUrl={onOpenExternalUrl} />
          </div>
        ) : null}
        {shell.mountedTabs.has('timeline') ? (
          <div
            className={
              activeTab === 'timeline'
                ? 'absolute inset-0 flex flex-col'
                : 'invisible absolute inset-0 flex flex-col'
            }
          >
            <PullRequestTimelineTab onOpenExternalUrl={onOpenExternalUrl} />
          </div>
        ) : null}
        {shell.mountedTabs.has('code') ? (
          <div
            className={
              activeTab === 'code'
                ? 'absolute inset-0 flex flex-col'
                : 'invisible absolute inset-0 flex flex-col'
            }
          >
            <PullRequestCodeTab />
          </div>
        ) : null}
      </div>
      {detail.pullRequest ? (
        <div className="absolute right-4 bottom-3 z-20">
          <PullRequestComposer />
        </div>
      ) : null}
    </section>
  );
});
