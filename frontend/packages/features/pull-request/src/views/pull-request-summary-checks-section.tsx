import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  type PullRequestCheckRunView,
  PullRequestJobLogDialog,
  PullRequestSection,
  PullRequestSummaryChecks,
  toastManager,
} from '@batonai/ui/components';
import { RotateCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { mapDetailedCheckStatus, translateDetailedCheckStatus } from './pull-request-view-labels';

export interface PullRequestSummaryChecksSectionProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestSummaryChecksSection = observer(function PullRequestSummaryChecksSection({
  onOpenExternalUrl,
}: PullRequestSummaryChecksSectionProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const [activeLogJob, setActiveLogJob] = useState<{ jobId: number; name: string } | undefined>(
    undefined,
  );

  const handleRerunFailed = usePersistCallback(() => {
    void service.rerunChecks(true);
  });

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

  const hasFailed = detail.checksSummary.failed + detail.checksSummary.cancelled > 0;
  const busy = Boolean(detail.busyAction);
  const activeLog = activeLogJob ? detail.jobLogs[activeLogJob.jobId] : undefined;

  return (
    <>
      <PullRequestSection
        key={`checks:${detail.prKey}`}
        openKey={`${detail.prKey}:checks`}
        name="checks"
        title={t('checksHeading')}
        defaultOpen={false}
        actions={
          hasFailed ? (
            <Button size="xs" variant="ghost-muted" disabled={busy} onClick={handleRerunFailed}>
              <RotateCw aria-hidden className="size-3" />
              <span>{t('rerunFailedChecks')}</span>
            </Button>
          ) : null
        }
      >
        <PullRequestSummaryChecks
          checks={checkViews}
          emptyLabel={t('checksNone')}
          viewLogLabel={t('viewLog')}
          onViewLog={handleViewLog}
          onOpenDetails={onOpenExternalUrl}
        />
      </PullRequestSection>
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
