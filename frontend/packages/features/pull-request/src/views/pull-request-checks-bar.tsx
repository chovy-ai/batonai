import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type PullRequestCheckRunView,
  PullRequestChecksPopover,
  type PullRequestChecksPopoverLabels,
  PullRequestJobLogDialog,
  toastManager,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import {
  formatChecksHeading,
  formatChecksSummaryText,
  mapDetailedCheckStatus,
  translateDetailedCheckStatus,
} from './pull-request-view-labels';

export interface PullRequestChecksBarProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestChecksBar = observer(function PullRequestChecksBar({
  onOpenExternalUrl,
}: PullRequestChecksBarProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const [activeLogJob, setActiveLogJob] = useState<{ jobId: number; name: string } | undefined>(
    undefined,
  );

  const heading = detail ? formatChecksHeading(t, detail.checksSummary) : t('checksHeading');
  const summaryText = detail ? formatChecksSummaryText(t, detail.checksSummary) : t('checksNone');
  const checksLabels = useMemo<PullRequestChecksPopoverLabels>(
    () => ({
      heading,
      summaryText,
      emptyText: t('checksNone'),
      rerunFailed: t('rerunFailedChecks'),
      rerunAll: t('rerunAllChecks'),
      viewLog: t('viewLog'),
      details: t('checkDetails'),
      showAll: t('checksShowAll'),
      showLess: t('checksShowLess'),
    }),
    [heading, summaryText, t],
  );

  const handleRerunFailed = usePersistCallback(() => void service.rerunChecks(true));
  const handleRerunAll = usePersistCallback(() => void service.rerunChecks(false));
  const handleViewLog = usePersistCallback((jobId: number, name: string) => {
    setActiveLogJob({ jobId, name });
    void service.readJobLog(jobId);
  });
  const handleLogOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      setActiveLogJob(undefined);
    }
  });
  const handleCopyLog = usePersistCallback((text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });

  if (!detail) {
    return null;
  }

  const checkViews: PullRequestCheckRunView[] = detail.checks.map((run) => {
    const mappedStatus = mapDetailedCheckStatus(run.status, run.conclusion);
    return {
      id: run.nativeRef || `${run.name}:${run.jobId}`,
      name: run.name,
      description: run.workflowName ? `${run.workflowName} / ${run.name}` : run.name,
      status: mappedStatus,
      statusText: translateDetailedCheckStatus(t, mappedStatus),
      detailsUrl: run.detailsUrl || undefined,
      jobId: run.jobId > 0 ? run.jobId : undefined,
    };
  });
  const activeLog = activeLogJob ? detail.jobLogs[activeLogJob.jobId] : undefined;

  return (
    <>
      <PullRequestChecksPopover
        status={detail.checksSummary.status}
        checks={checkViews}
        hasFailed={detail.checksSummary.failed + detail.checksSummary.cancelled > 0}
        busy={Boolean(detail.busyAction)}
        labels={checksLabels}
        onRerunFailed={handleRerunFailed}
        onRerunAll={handleRerunAll}
        onViewLog={handleViewLog}
        onOpenDetails={onOpenExternalUrl}
      />
      <PullRequestJobLogDialog
        open={Boolean(activeLogJob)}
        jobName={activeLogJob?.name ?? ''}
        content={activeLog?.content}
        truncated={activeLog?.truncated}
        loading={
          activeLogJob !== undefined && detail.loadingJobLogId === activeLogJob.jobId && !activeLog
        }
        loadingLabel={t('loadingLog')}
        truncatedLabel={t('logTruncated')}
        copyLabel={t('copyLog')}
        closeLabel={t('closeDialog')}
        onOpenChange={handleLogOpenChange}
        onCopy={handleCopyLog}
      />
    </>
  );
});
