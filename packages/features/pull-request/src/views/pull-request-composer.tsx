import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  PullRequestComposerBar,
  type PullRequestComposerBarLabels,
  type PullRequestReviewEventKind,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';

export const PullRequestComposer = observer(function PullRequestComposer() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const detail = service.model.activeDetail;

  const pendingCount = detail?.pendingComments.length ?? 0;

  const labels = useMemo<PullRequestComposerBarLabels>(
    () => ({
      commentMode: t('commentMode'),
      reviewMode: t('reviewMode'),
      commentPlaceholder: t('commentPlaceholder'),
      reviewPlaceholder: t('reviewPlaceholder'),
      submitComment: t('submitComment'),
      submitReview: t('submitReview'),
      approve: t('reviewApprove'),
      requestChanges: t('reviewRequestChanges'),
      commentOnly: t('reviewComment'),
      pendingCountLabel:
        pendingCount > 0 ? t('codePendingCount', { count: pendingCount }) : undefined,
    }),
    [pendingCount, t],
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
  const handleSubmitComment = usePersistCallback(() => {
    if (!detail) {
      return;
    }
    void service.createComment(detail.commentDraftBody);
  });
  const handleSubmitReview = usePersistCallback(() => {
    if (!detail) {
      return;
    }
    void service.submitReview(detail.pendingEvent, detail.reviewDraftBody);
  });

  if (!detail) {
    return null;
  }

  return (
    <PullRequestComposerBar
      commentBody={detail.commentDraftBody}
      reviewBody={detail.reviewDraftBody}
      reviewEvent={detail.pendingEvent}
      pendingCommentCount={pendingCount}
      busy={Boolean(detail.busyAction)}
      labels={labels}
      onCommentBodyChange={handleCommentChange}
      onReviewBodyChange={handleReviewChange}
      onReviewEventChange={handleEventChange}
      onSubmitComment={handleSubmitComment}
      onSubmitReview={handleSubmitReview}
    />
  );
});
