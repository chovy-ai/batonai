import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestActivityUnavailable,
  PullRequestTimelineGhost,
  PullRequestTimelineList,
  toastManager,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { buildTimelineLabels, mapTimelineRowItems } from './pull-request-view-labels';

export interface PullRequestTimelineTabProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestTimelineTab = observer(function PullRequestTimelineTab({
  onOpenExternalUrl,
}: PullRequestTimelineTabProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const { activeDetail: detail, activeAccountLogin } = service.model;

  const labels = useMemo(() => buildTimelineLabels(t), [t]);

  const handleRefresh = usePersistCallback(() => {
    void service.refreshDetail();
  });

  const handleOpenCommit = usePersistCallback((_sha: string, htmlUrl?: string) => {
    if (htmlUrl && onOpenExternalUrl) {
      onOpenExternalUrl(htmlUrl);
      return;
    }
    service.setActiveTab('code');
  });

  const handleToggleResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );

  const handleUpdateComment = usePersistCallback(async (commentId: number, body: string) => {
    const ok = await service.updateComment(commentId, body);
    if (!ok) {
      toastManager.add({ type: 'error', title: t('commentSaveFailed') });
    }
    return ok;
  });

  if (!detail) {
    return null;
  }

  if (detail.activityLoading) {
    return <PullRequestTimelineGhost ariaLabel={t('activityLoadingTimeline')} />;
  }

  if (detail.activityError) {
    return (
      <PullRequestActivityUnavailable
        title={t('activityUnavailableTitle')}
        error={detail.activityError}
        retryLabel={t('retry')}
        onRetry={handleRefresh}
      />
    );
  }

  const pr = detail.pullRequest;
  const repoBaseUrl =
    detail.repoInfo?.htmlUrl || (pr ? `https://${pr.host}/${pr.owner}/${pr.repo}` : undefined);
  const items = mapTimelineRowItems(detail, t, activeAccountLogin);

  return (
    <PullRequestTimelineList
      items={items}
      scrollKey={`${detail.prKey}:${detail.timelineOrder}`}
      scopeKey={detail.prKey}
      repoBaseUrl={repoBaseUrl}
      busy={Boolean(detail.busyAction)}
      emptyLabel={t('noTimelineEvents')}
      locale={locale}
      labels={labels}
      onOpenCommit={handleOpenCommit}
      onToggleResolved={handleToggleResolved}
      onUpdateComment={handleUpdateComment}
      onOpenExternal={onOpenExternalUrl}
    />
  );
});
