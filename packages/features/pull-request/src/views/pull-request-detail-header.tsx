import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Badge,
  Button,
  PullRequestActionsMenu,
  PullRequestBaseBranch,
  PullRequestChangeBreakdownStat,
  PullRequestMergeButton,
  type PullRequestMergeMethodKind,
  PullRequestStatusIcon,
  PullRequestTitleEditor,
  toastManager,
} from '@batonai/ui/components';
import { ExternalLink, TriangleAlert } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { PullRequestChecksBar } from './pull-request-checks-bar';
import { pullRequestMessages } from './pull-request-i18n';
import { buildDetailHeaderLabels, translatePrStatus } from './pull-request-view-labels';

export interface PullRequestDetailHeaderProps {
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestDetailHeader = observer(function PullRequestDetailHeader({
  onOpenExternalUrl,
}: PullRequestDetailHeaderProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;

  const headerLabels = useMemo(() => buildDetailHeaderLabels(t), [t]);

  const handleSaveTitle = usePersistCallback((nextTitle: string) => service.updateTitle(nextTitle));
  const handleSaveBase = usePersistCallback((nextBase: string) => service.setBaseBranch(nextBase));
  const handleMerge = usePersistCallback((method: PullRequestMergeMethodKind, delBranch: boolean) =>
    service.merge(method, delBranch),
  );
  const handleClose = usePersistCallback(() => void service.close());
  const handleReopen = usePersistCallback(() => void service.reopen());
  const handleSetDraft = usePersistCallback(() => void service.setDraft(true));
  const handleMarkReady = usePersistCallback(() => void service.setDraft(false));
  const handleUpdateBranch = usePersistCallback(() => void service.updateBranch());
  const handleToggleAutoMerge = usePersistCallback(() => {
    const enabled = !pr?.autoMergeMethod;
    void service.setAutoMerge(enabled, detail?.mergeActionState.defaultMethod ?? 'squash');
  });
  const handleCopyLink = usePersistCallback(() => {
    if (!pr?.htmlUrl) {
      return;
    }
    void navigator.clipboard?.writeText(pr.htmlUrl).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });
  const handleOpenExternal = usePersistCallback(() => {
    if (pr?.htmlUrl) {
      onOpenExternalUrl?.(pr.htmlUrl);
    }
  });
  const handleRefresh = usePersistCallback(() => void service.refreshDetail());

  if (!detail || !pr) {
    return null;
  }

  const busy = Boolean(detail.busyAction);

  return (
    <header className="flex shrink-0 flex-col gap-2.5 border-b border-border px-5 pt-4 pb-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <PullRequestStatusIcon
            status={pr.status}
            isDraft={pr.isDraft}
            hasConflicts={pr.mergeability === 'conflicting'}
            label={translatePrStatus(t, pr.status, pr.isDraft)}
            conflictLabel={t('conflictWarningLabel')}
          />
          <span className="truncate font-mono">
            {pr.owner}/{pr.repo}
          </span>
          <Button
            size="xs"
            variant="ghost"
            onClick={handleOpenExternal}
            className="h-5 px-1 font-mono"
          >
            <span>{`#${pr.number}`}</span>
            <ExternalLink aria-hidden className="size-3" />
          </Button>
          {pr.autoMergeMethod ? (
            <Badge size="sm" variant="info">
              {t('autoMergeActiveBadge')}
            </Badge>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {pr.status === 'open' ? (
            <PullRequestMergeButton
              prKey={detail.prKey}
              canMerge={detail.mergeActionState.canMerge}
              busy={busy}
              defaultMethod={detail.mergeActionState.defaultMethod}
              labels={headerLabels.merge}
              onMerge={handleMerge}
            />
          ) : null}
          <PullRequestActionsMenu
            status={pr.status}
            isDraft={pr.isDraft}
            autoMergeEnabled={Boolean(pr.autoMergeMethod)}
            allowAutoMerge={detail.repoInfo?.permissions.push ?? true}
            busy={busy}
            labels={headerLabels.actions}
            onClose={handleClose}
            onReopen={handleReopen}
            onSetDraft={handleSetDraft}
            onMarkReady={handleMarkReady}
            onUpdateBranch={handleUpdateBranch}
            onToggleAutoMerge={handleToggleAutoMerge}
            onCopyLink={handleCopyLink}
            onOpenExternal={handleOpenExternal}
            onRefresh={handleRefresh}
          />
        </div>
      </div>
      <PullRequestTitleEditor
        title={pr.title}
        editable={pr.status === 'open'}
        busy={busy}
        editLabel={t('editTitle')}
        saveLabel={t('save')}
        cancelLabel={t('cancel')}
        onSave={handleSaveTitle}
      />
      <div className="flex flex-wrap items-center gap-3">
        <PullRequestBaseBranch
          headBranch={pr.headBranch}
          baseBranch={pr.baseBranch}
          editable={pr.status === 'open'}
          busy={busy}
          copyLabel={t('copyBranch')}
          copiedLabel={t('copied')}
          editLabel={t('baseBranchEdit')}
          saveLabel={t('save')}
          cancelLabel={t('cancel')}
          onSaveBaseBranch={handleSaveBase}
        />
        <PullRequestChangeBreakdownStat
          additions={pr.additions}
          deletions={pr.deletions}
          breakdown={detail.changeBreakdown}
          labels={headerLabels.breakdown}
        />
        <PullRequestChecksBar onOpenExternalUrl={onOpenExternalUrl} />
      </div>
      {detail.actionError ? (
        <div className="flex items-center gap-1.5 rounded-md border border-border bg-error-surface px-2.5 py-1.5 text-xs text-error-foreground">
          <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">{detail.actionError}</span>
        </div>
      ) : null}
    </header>
  );
});
