import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  type CodeReviewLineSide,
  DiffCommentAnnotation,
  PendingReviewCommentCard,
  PullRequestReviewThreadCard,
  type PullRequestReviewThreadCardLabels,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import type { CodeLineAnnotationPayload } from './pull-request-code-logic';
import { pullRequestMessages } from './pull-request-i18n';

export interface PullRequestCodeAnnotationProps {
  readonly path: string;
  readonly lineNumber: number;
  readonly side: CodeReviewLineSide;
  readonly payload: CodeLineAnnotationPayload;
  readonly onSubmitDraft: (
    path: string,
    lineNumber: number,
    side: CodeReviewLineSide,
    body: string,
  ) => void;
  readonly onCancelDraft: () => void;
}

export const PullRequestCodeAnnotation = observer(function PullRequestCodeAnnotation({
  path,
  lineNumber,
  side,
  payload,
  onSubmitDraft,
  onCancelDraft,
}: PullRequestCodeAnnotationProps) {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const busy = Boolean(service.model.activeDetail?.busyAction);

  const threadLabels = useMemo<PullRequestReviewThreadCardLabels>(
    () => ({
      resolved: t('resolvedBadge'),
      outdated: t('outdatedBadge'),
      resolve: t('resolveThread'),
      unresolve: t('unresolveThread'),
      replyPlaceholder: t('replyPlaceholder'),
      replyAction: t('replyAction'),
      showMoreReplies: (count: number) => t('showMoreReplies', { count }),
    }),
    [t],
  );

  const handleReply = usePersistCallback((nativeRef: string, body: string) =>
    service.replyToReviewThread(nativeRef, body),
  );
  const handleToggleResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );
  const handleUpdatePending = usePersistCallback((id: string, body: string) => {
    service.updatePendingComment(id, body);
  });
  const handleRemovePending = usePersistCallback((id: string) => {
    service.removePendingComment(id);
  });

  return (
    <div className="flex flex-col gap-2 px-3 py-2 font-sans">
      {payload.reviewThreads.map((reviewThread) => (
        <PullRequestReviewThreadCard
          key={reviewThread.nativeRef}
          reviewThread={reviewThread}
          showPathHeader={false}
          busy={busy}
          locale={locale}
          labels={threadLabels}
          onReply={handleReply}
          onToggleResolved={handleToggleResolved}
        />
      ))}
      {payload.pendingComments.map((comment) => (
        <PendingReviewCommentCard
          key={comment.id}
          id={comment.id}
          body={comment.body}
          pendingBadgeLabel={t('pendingBadge')}
          editLabel={t('edit')}
          deleteLabel={t('delete')}
          saveLabel={t('save')}
          cancelLabel={t('cancel')}
          onUpdate={handleUpdatePending}
          onRemove={handleRemovePending}
        />
      ))}
      {payload.composing ? (
        <DiffCommentAnnotation
          path={path}
          lineNumber={lineNumber}
          side={side}
          placeholder={t('codeAddComment')}
          submitLabel={t('codeAddPending')}
          cancelLabel={t('cancel')}
          onSubmit={onSubmitDraft}
          onCancel={onCancelDraft}
        />
      ) : null}
    </div>
  );
});
