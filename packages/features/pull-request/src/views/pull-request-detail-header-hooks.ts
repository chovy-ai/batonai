import { usePersistCallback, useTranslator } from '@batonai/ui';
import { type PullRequestMergeMethodKind, toastManager } from '@batonai/ui/components';
import { useEffect, useState } from 'react';
import type { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export function usePullRequestDetailHeaderActions(
  service: IPullRequestService,
  onOpenExternalUrl?: (url: string) => void,
) {
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;

  const [mergeMethod, setMergeMethod] = useState<PullRequestMergeMethodKind>('squash');
  const [deleteBranch, setDeleteBranch] = useState(false);
  const [baseDialogOpen, setBaseDialogOpen] = useState(false);

  const prKey = detail?.prKey ?? '';
  const defaultMethod = detail?.mergeActionState.defaultMethod ?? 'squash';
  const [scopedKey, setScopedKey] = useState(prKey);
  if (scopedKey !== prKey) {
    setScopedKey(prKey);
    setMergeMethod(defaultMethod);
    setDeleteBranch(false);
  }

  useEffect(() => {
    setMergeMethod(defaultMethod);
  }, [defaultMethod]);

  const actionError = detail?.actionError;
  useEffect(() => {
    if (actionError) {
      toastManager.add({ type: 'error', title: t('actionFailedTitle'), description: actionError });
    }
  }, [actionError, t]);

  const handleSaveTitle = usePersistCallback((nextTitle: string) => service.updateTitle(nextTitle));
  const handleSaveBase = usePersistCallback((nextBase: string) => service.setBaseBranch(nextBase));
  const handleMerge = usePersistCallback(() => void service.merge(mergeMethod, deleteBranch));
  const handleClose = usePersistCallback(() => void service.close());
  const handleReopen = usePersistCallback(() => void service.reopen());
  const handleSetDraft = usePersistCallback(() => void service.setDraft(true));
  const handleMarkReady = usePersistCallback(() => void service.setDraft(false));
  const handleUpdateBranch = usePersistCallback(() => void service.updateBranch());
  const handleEnableAutoMerge = usePersistCallback(
    () => void service.setAutoMerge(true, mergeMethod),
  );
  const handleToggleAutoMerge = usePersistCallback(() => {
    void service.setAutoMerge(!pr?.autoMergeMethod, mergeMethod);
  });
  const handleApprove = usePersistCallback(() => service.submitReview('approve', ''));
  const handleRefresh = usePersistCallback(() => void service.refreshDetail());
  const handleLoadNewCommits = usePersistCallback(() => void service.acknowledgeNewCommits());
  const handleOpenBaseDialog = usePersistCallback(() => setBaseDialogOpen(true));
  const handleToggleTimelineOrder = usePersistCallback(() => {
    if (!detail) {
      return;
    }
    service.setTimelineOrder(detail.timelineOrder === 'newest' ? 'oldest' : 'newest');
  });
  const handleCopyLink = usePersistCallback(() => {
    if (!pr?.htmlUrl) {
      return;
    }
    void navigator.clipboard?.writeText(pr.htmlUrl).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });
  const handleCopyNumber = usePersistCallback(() => {
    if (!pr) {
      return;
    }
    void navigator.clipboard?.writeText(`#${pr.number}`).then(() => {
      toastManager.add({ title: t('copied'), type: 'success' });
    });
  });
  const handleOpenExternal = usePersistCallback(() => {
    if (pr?.htmlUrl) {
      onOpenExternalUrl?.(pr.htmlUrl);
    }
  });

  return {
    mergeMethod,
    setMergeMethod,
    deleteBranch,
    setDeleteBranch,
    baseDialogOpen,
    setBaseDialogOpen,
    handleSaveTitle,
    handleSaveBase,
    handleMerge,
    handleClose,
    handleReopen,
    handleSetDraft,
    handleMarkReady,
    handleUpdateBranch,
    handleEnableAutoMerge,
    handleToggleAutoMerge,
    handleApprove,
    handleRefresh,
    handleLoadNewCommits,
    handleOpenBaseDialog,
    handleToggleTimelineOrder,
    handleCopyLink,
    handleCopyNumber,
    handleOpenExternal,
  };
}
