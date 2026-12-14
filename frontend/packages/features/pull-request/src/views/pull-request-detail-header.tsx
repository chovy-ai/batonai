import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import {
  PullRequestBaseBranchDialog,
  PullRequestDetailCrumbs,
  PullRequestDetailHeaderFrame,
  PullRequestDetailTabBar,
  type PullRequestDetailTabId,
  type PullRequestDetailTabItem,
  PullRequestDetailTimelineControls,
  PullRequestUnseenCommitsAlert,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type Ref, useMemo } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { PullRequestChecksBar } from './pull-request-checks-bar';
import { PullRequestDetailHeaderActions } from './pull-request-detail-header-actions';
import { usePullRequestDetailHeaderActions } from './pull-request-detail-header-hooks';
import { PullRequestDetailHeaderMeta } from './pull-request-detail-header-meta';
import { pullRequestMessages } from './pull-request-i18n';
import { buildDetailHeaderLabels } from './pull-request-view-labels';

export interface PullRequestDetailHeaderProps {
  readonly tabs: readonly PullRequestDetailTabItem[];
  readonly activeTab: PullRequestDetailTabId;
  readonly condensed?: boolean;
  readonly condensedRowRef?: Ref<HTMLDivElement>;
  readonly foldRef?: Ref<HTMLDivElement>;
  readonly onTabChange: (tab: PullRequestDetailTabId) => void;
  readonly onTabIntent?: (tab: PullRequestDetailTabId) => void;
  readonly onBack?: () => void;
  readonly onFinishReview?: () => void;
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestDetailHeader = observer(function PullRequestDetailHeader({
  tabs,
  activeTab,
  condensed = false,
  condensedRowRef,
  foldRef,
  onTabChange,
  onTabIntent,
  onBack,
  onFinishReview,
  onOpenExternalUrl,
}: PullRequestDetailHeaderProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;
  const h = usePullRequestDetailHeaderActions(service, onOpenExternalUrl);

  const labels = useMemo(
    () => buildDetailHeaderLabels(t, h.mergeMethod, pr?.baseBranch ?? 'main'),
    [t, h.mergeMethod, pr?.baseBranch],
  );

  if (!detail || !pr) {
    return null;
  }

  const busy = Boolean(detail.busyAction);
  const repository = `${pr.owner}/${pr.repo}`;

  return (
    <>
      <PullRequestDetailHeaderFrame
        condensed={condensed}
        condensedRowRef={condensedRowRef}
        foldRef={foldRef}
        crumbs={
          <PullRequestDetailCrumbs
            repository={repository}
            number={pr.number}
            title={pr.title}
            status={pr.status}
            isDraft={pr.isDraft}
            condensed={condensed}
            repositoryUrl={detail.repoInfo?.htmlUrl}
            pullRequestUrl={pr.htmlUrl}
            backLabel={t('backToList')}
            openRepositoryLabel={t('openRepository', { repository })}
            openPullRequestLabel={t('openOnGithub')}
            onBack={onBack}
            onOpenUrl={onOpenExternalUrl}
          />
        }
        actions={
          <PullRequestDetailHeaderActions
            detail={detail}
            mergeMethod={h.mergeMethod}
            deleteBranch={h.deleteBranch}
            primaryLabels={labels.primary}
            approveLabels={labels.approve}
            actionsLabels={labels.actions}
            onSelectMergeMethod={h.setMergeMethod}
            onDeleteBranchChange={h.setDeleteBranch}
            onMerge={h.handleMerge}
            onEnableAutoMerge={h.handleEnableAutoMerge}
            onToggleAutoMerge={h.handleToggleAutoMerge}
            onApprove={h.handleApprove}
            onFinishReview={onFinishReview}
            onRefresh={h.handleRefresh}
            onSetDraft={h.handleSetDraft}
            onMarkReady={h.handleMarkReady}
            onUpdateBranch={h.handleUpdateBranch}
            onOpenBaseDialog={h.handleOpenBaseDialog}
            onOpenExternal={h.handleOpenExternal}
            onCopyLink={h.handleCopyLink}
            onCopyNumber={h.handleCopyNumber}
            onClose={h.handleClose}
            onReopen={h.handleReopen}
          />
        }
        condensedRow={
          <PullRequestDetailHeaderMeta
            detail={detail}
            mode="condensed"
            condensed={condensed}
            baseBranchLabels={labels.baseBranch}
            breakdownLabels={labels.breakdown}
            onSaveTitle={h.handleSaveTitle}
            onUpdateBranch={h.handleUpdateBranch}
            onOpenExternalUrl={onOpenExternalUrl}
          />
        }
        body={
          <PullRequestDetailHeaderMeta
            detail={detail}
            mode="expanded"
            condensed={condensed}
            baseBranchLabels={labels.baseBranch}
            breakdownLabels={labels.breakdown}
            onSaveTitle={h.handleSaveTitle}
            onUpdateBranch={h.handleUpdateBranch}
            onOpenExternalUrl={onOpenExternalUrl}
          />
        }
        unseenAlert={
          detail.unseenHeadSha && detail.seenHeadSha ? (
            <PullRequestUnseenCommitsAlert
              description={t('unseenCommitsDescription', { sha: detail.seenHeadSha.slice(0, 7) })}
              actionLabel={t('loadNewCommits')}
              disabled={detail.refreshing}
              onLoadNewCommits={h.handleLoadNewCommits}
            />
          ) : null
        }
        tabBar={
          <PullRequestDetailTabBar
            tabs={tabs}
            value={activeTab}
            ariaLabel={t('pullRequestTabsAria')}
            onValueChange={onTabChange}
            onTabIntent={onTabIntent}
          >
            {activeTab === 'summary' ? (
              <PullRequestChecksBar onOpenExternalUrl={onOpenExternalUrl} />
            ) : activeTab === 'timeline' ? (
              <PullRequestDetailTimelineControls
                commentCount={pr.commentCount}
                commitCount={detail.commits.length}
                approvalCount={detail.approvalCount}
                order={detail.timelineOrder}
                activityLoading={detail.activityLoading}
                activityError={Boolean(detail.activityError)}
                newestLabel={t('timelineNewestFirst')}
                oldestLabel={t('timelineOldestFirst')}
                toggleAriaLabel={
                  detail.timelineOrder === 'newest'
                    ? t('timelineShowOldestAria')
                    : t('timelineShowNewestAria')
                }
                onToggleOrder={h.handleToggleTimelineOrder}
              />
            ) : null}
          </PullRequestDetailTabBar>
        }
      />
      <PullRequestBaseBranchDialog
        open={h.baseDialogOpen}
        baseBranch={pr.baseBranch}
        busy={busy}
        labels={labels.baseBranchDialog}
        onOpenChange={h.setBaseDialogOpen}
        onSave={h.handleSaveBase}
      />
    </>
  );
});
