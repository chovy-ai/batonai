import { useTranslator } from '@batonai/ui';
import {
  PullRequestActionsMenu,
  type PullRequestActionsMenuLabels,
  PullRequestApproveAction,
  type PullRequestApproveActionLabels,
  type PullRequestMergeMethodKind,
  PullRequestPrimaryAction,
  type PullRequestPrimaryActionLabels,
  PullRequestPrivateBadge,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { IPullRequestDetailModel } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestDetailHeaderActionsProps {
  readonly detail: IPullRequestDetailModel;
  readonly mergeMethod: PullRequestMergeMethodKind;
  readonly deleteBranch: boolean;
  readonly primaryLabels: PullRequestPrimaryActionLabels;
  readonly approveLabels: PullRequestApproveActionLabels;
  readonly actionsLabels: PullRequestActionsMenuLabels;
  readonly onSelectMergeMethod: (method: PullRequestMergeMethodKind) => void;
  readonly onDeleteBranchChange: (checked: boolean) => void;
  readonly onMerge: () => void;
  readonly onEnableAutoMerge: () => void;
  readonly onToggleAutoMerge: () => void;
  readonly onApprove: () => Promise<boolean>;
  readonly onFinishReview?: () => void;
  readonly onRefresh: () => void;
  readonly onSetDraft: () => void;
  readonly onMarkReady: () => void;
  readonly onUpdateBranch: () => void;
  readonly onOpenBaseDialog: () => void;
  readonly onOpenExternal: () => void;
  readonly onCopyLink: () => void;
  readonly onCopyNumber: () => void;
  readonly onClose: () => void;
  readonly onReopen: () => void;
}

export const PullRequestDetailHeaderActions = observer(function PullRequestDetailHeaderActions({
  detail,
  mergeMethod,
  deleteBranch,
  primaryLabels,
  approveLabels,
  actionsLabels,
  onSelectMergeMethod,
  onDeleteBranchChange,
  onMerge,
  onEnableAutoMerge,
  onToggleAutoMerge,
  onApprove,
  onFinishReview,
  onRefresh,
  onSetDraft,
  onMarkReady,
  onUpdateBranch,
  onOpenBaseDialog,
  onOpenExternal,
  onCopyLink,
  onCopyNumber,
  onClose,
  onReopen,
}: PullRequestDetailHeaderActionsProps) {
  const t = useTranslator(pullRequestMessages);
  const pr = detail.pullRequest;
  if (!pr) {
    return null;
  }

  const busy = Boolean(detail.busyAction);
  const primary = detail.primaryControl;
  const mergeBlockedReason =
    detail.mergeActionState.reason === 'blocked' ? t('mergeBlockedTooltip') : null;
  const showMergeNow = primary === 'enable-auto-merge' || primary === 'auto-merge-armed';
  const emphasizedApprove = primary !== 'merge' && primary !== 'enable-auto-merge';

  return (
    <>
      {detail.repoInfo?.isPrivate ? <PullRequestPrivateBadge label={t('privateBadge')} /> : null}
      {detail.viewerReview !== null ? (
        <PullRequestApproveAction
          pullRequestKey={detail.prKey}
          state={detail.viewerReview}
          hasPendingDraft={detail.hasPendingReviewDraft}
          emphasized={emphasizedApprove}
          busy={busy}
          labels={approveLabels}
          onApprove={onApprove}
          onFinishReview={onFinishReview}
        />
      ) : null}
      <PullRequestPrimaryAction
        pullRequestKey={detail.prKey}
        primaryAction={primary}
        mergeBlockedReason={mergeBlockedReason}
        pendingAction={detail.busyAction ?? null}
        labels={primaryLabels}
        onReady={onMarkReady}
        onMerge={onMerge}
        onEnableAutoMerge={onEnableAutoMerge}
      />
      <PullRequestActionsMenu
        pullRequestKey={detail.prKey}
        status={pr.status}
        isDraft={pr.isDraft}
        autoMergeEnabled={Boolean(pr.autoMergeMethod)}
        allowAutoMerge={detail.repoInfo?.permissions.push ?? true}
        refreshing={detail.refreshing}
        busy={busy}
        showMergeNow={showMergeNow}
        showUpdateBranch={Boolean(detail.baseFreshness?.canUpdate)}
        selectedMergeMethod={mergeMethod}
        deleteBranchAfterMerge={deleteBranch}
        labels={actionsLabels}
        onRefresh={onRefresh}
        onSetDraft={onSetDraft}
        onMarkReady={onMarkReady}
        onMergeNow={onMerge}
        onToggleAutoMerge={onToggleAutoMerge}
        onUpdateBranch={onUpdateBranch}
        onChangeBaseBranch={detail.canEditTitle ? onOpenBaseDialog : undefined}
        onSelectMergeMethod={onSelectMergeMethod}
        onDeleteBranchChange={onDeleteBranchChange}
        onOpenExternal={onOpenExternal}
        onCopyLink={onCopyLink}
        onCopyNumber={onCopyNumber}
        onClose={onClose}
        onReopen={onReopen}
      />
    </>
  );
});
