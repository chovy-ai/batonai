import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestComposerBar,
  type PullRequestComposerBarLabels,
  type PullRequestReviewEventKind,
  toastManager,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { IPullRequestService } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export const PullRequestComposer = observer(function PullRequestComposer() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;
  const pr = detail?.pullRequest;
  const [submittingAction, setSubmittingAction] = useState<'comment' | 'close' | 'reopen' | null>(
    null,
  );

  const pendingCount = detail?.pendingComments.length ?? 0;

  const labels = useMemo<PullRequestComposerBarLabels>(
    () => ({
      commentMode: t('commentMode'),
      reviewMode: t('reviewMode'),
      reviewModeWithCount: (count: number) => t('composerReviewWithCount', { count }),
      commentPlaceholder: t('commentPlaceholder'),
      reviewPlaceholder: t('composerReviewPlaceholderRequired'),
      reviewPlaceholderOptional: t('reviewPlaceholder'),
      submitComment: t('submitComment'),
      posting: t('composerPosting'),
      submitReview: t('submitReview'),
      submitting: t('composerSubmitting'),
      approve: t('reviewApprove'),
      requestChanges: t('reviewRequestChanges'),
      commentOnly: t('reviewComment'),
      verdictAriaLabel: t('composerVerdictAria'),
      closeWithComment: t('composerCloseWithComment'),
      confirmClose: t('confirmClose'),
      closing: t('composerClosing'),
      reopenWithComment: t('composerReopenWithComment'),
      reopening: t('composerReopening'),
      discardPending: t('composerDiscardPending'),
      removePendingAria: t('composerRemovePending'),
      closeComposer: t('composerClose'),
      modeAriaLabel: t('composerModeAria'),
      triggerAriaLabel:
        pendingCount > 0
          ? t('composerTriggerPending', { count: pendingCount })
          : detail?.hasPendingReviewDraft
            ? t('composerTriggerReview')
            : t('composerTriggerComment'),
      pendingCountLabel:
        pendingCount > 0 ? t('codePendingCount', { count: pendingCount }) : undefined,
    }),
    [detail?.hasPendingReviewDraft, pendingCount, t],
  );

  const handleCommentChange = usePersistCallback((body: string) => {
    service.setCommentDraftBody(body);
  });
  const handleReviewChange = usePersistCallback((body: string) => {
    service.setReviewDraftBody(body);
  });
  const handleEventChange = usePersistCallback((event: PullRequestReviewEventKind) => {
    service.setReviewDraftEvent(event);
  });
  const handleRemovePending = usePersistCallback((id: string) => {
    service.removePendingComment(id);
  });
  const handleClearPending = usePersistCallback(() => {
    service.clearPendingComments();
  });
  const handleSubmitComment = usePersistCallback(async () => {
    if (!detail) {
      return false;
    }
    setSubmittingAction('comment');
    const ok = await service.createComment(detail.commentDraftBody.trim());
    setSubmittingAction(null);
    if (!ok) {
      toastManager.add({ type: 'error', title: t('commentPostFailed') });
    }
    return ok;
  });
  const handleCommentAction = usePersistCallback(async (action: 'close' | 'reopen') => {
    if (!detail) {
      return false;
    }
    setSubmittingAction(action);
    const body = detail.commentDraftBody.trim();
    const result =
      action === 'close'
        ? await service.commentAndClose(body)
        : await service.commentAndReopen(body);
    setSubmittingAction(null);
    if (!result.commentPosted) {
      toastManager.add({ type: 'error', title: t('commentPostFailed') });
      return false;
    }
    return true;
  });
  const handleSubmitReview = usePersistCallback(async () => {
    if (!detail) {
      return false;
    }
    const event = detail.pendingEvent;
    const ok = await service.submitReview(event, detail.reviewDraftBody);
    if (ok) {
      toastManager.add({
        type: 'success',
        title:
          event === 'approve'
            ? t('approvedToastTitle')
            : event === 'request_changes'
              ? t('reviewChangesRequestedToast')
              : t('reviewSubmittedToast'),
      });
    } else {
      toastManager.add({ type: 'error', title: t('reviewSubmitFailed') });
    }
    return ok;
  });

  if (!detail || !pr) {
    return null;
  }

  const followUpAction = pr.status === 'open' ? 'close' : pr.status === 'closed' ? 'reopen' : null;

  return (
    <PullRequestComposerBar
      key={detail.prKey}
      scopeKey={detail.prKey}
      commentBody={detail.commentDraftBody}
      reviewBody={detail.reviewDraftBody}
      reviewEvent={detail.pendingEvent}
      pendingCommentCount={pendingCount}
      pendingComments={detail.pendingComments}
      followUpAction={followUpAction}
      submittingAction={submittingAction}
      openReviewRequest={detail.openReviewNonce}
      busy={Boolean(detail.busyAction)}
      labels={labels}
      onCommentBodyChange={handleCommentChange}
      onReviewBodyChange={handleReviewChange}
      onReviewEventChange={handleEventChange}
      onRemovePendingComment={handleRemovePending}
      onClearPendingComments={handleClearPending}
      onSubmitComment={handleSubmitComment}
      onCommentAction={handleCommentAction}
      onSubmitReview={handleSubmitReview}
    />
  );
});
