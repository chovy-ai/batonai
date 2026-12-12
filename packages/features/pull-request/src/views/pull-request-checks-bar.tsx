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
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import {
  formatChecksSummaryText,
  mapCheckRunStatus,
  translateChecksStatus,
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

  const summaryText = detail ? formatChecksSummaryText(t, detail.checksSummary) : t('checksNone');
  const checksLabels = useMemo<PullRequestChecksPopoverLabels>(
    () => ({
      heading: t('checksHeading'),
      summaryText,
      emptyText: t('checksNone'),
      rerunFailed: t('rerunFailedChecks'),
      rerunAll: t('rerunAllChecks'),
      viewLog: t('viewLog'),
      details: t('checkDetails'),
    }),
    [summaryText, t],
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
    const mappedStatus = mapCheckRunStatus(run.status, run.conclusion);
    return {
      id: `${run.name}:${run.jobId}`,
      name: run.name,
      status: mappedStatus,
      statusText: run.conclusion || translateChecksStatus(t, mappedStatus) || run.status,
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
        hasFailed={detail.checksSummary.failed > 0}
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
