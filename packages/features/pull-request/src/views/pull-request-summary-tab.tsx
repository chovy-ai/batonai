import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  PullRequestCommentCard,
  type PullRequestCommentCardLabels,
  PullRequestReviewCard,
  PullRequestReviewThreadCard,
  type PullRequestReviewThreadCardLabels,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IPullRequestService } from '../pull-request/pull-request.interface';
import { PullRequestComposer } from './pull-request-composer';
import { pullRequestMessages } from './pull-request-i18n';
import { PullRequestSummaryMeta } from './pull-request-summary-meta';
import { translateReviewState } from './pull-request-view-labels';

export const PullRequestSummaryTab = observer(function PullRequestSummaryTab() {
  const service = useService(IPullRequestService);
  const t = useTranslator(pullRequestMessages);
  const locale = useLocale();
  const { activeDetail: detail, layout, activeAccountLogin } = service.model;

  const commentLabels = useMemo<PullRequestCommentCardLabels>(
    () => ({
      edit: t('edit'),
      delete: t('delete'),
      confirmDelete: t('confirmDelete'),
      writeTab: t('writeTab'),
      previewTab: t('previewTab'),
      save: t('save'),
      cancel: t('cancel'),
      placeholder: t('commentPlaceholder'),
      emptyPreview: t('emptyPreview'),
    }),
    [t],
  );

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

  const handleFilterClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.filter as typeof layout.commentFilter | undefined;
    if (next) {
      service.setCommentFilter(next);
    }
  });

  const handleUpdateComment = usePersistCallback((id: number, body: string) =>
    service.updateComment(id, body),
  );
  const handleDeleteComment = usePersistCallback((id: number) => service.deleteComment(id));
  const handleReplyThread = usePersistCallback((nativeRef: string, body: string) =>
    service.replyToReviewThread(nativeRef, body),
  );
  const handleToggleResolved = usePersistCallback((nativeRef: string, resolved: boolean) =>
    service.setReviewThreadResolved(nativeRef, resolved),
  );

  if (!detail) {
    return null;
  }

  const busy = Boolean(detail.busyAction);
  const filterButtons = [
    { value: 'all' as const, label: t('commentFilterAll') },
    { value: 'unresolved' as const, label: t('commentFilterUnresolved') },
    { value: 'comments' as const, label: t('commentFilterComments') },
    { value: 'reviews' as const, label: t('commentFilterReviews') },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
        <PullRequestSummaryMeta />
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">
              {t('conversationHeading')} ({detail.conversationItems.length})
            </h3>
            <div className="flex items-center gap-1">
              {filterButtons.map((btn) => (
                <Button
                  key={btn.value}
                  size="xs"
                  data-filter={btn.value}
                  variant={layout.commentFilter === btn.value ? 'secondary' : 'ghost'}
                  onClick={handleFilterClick}
                >
                  {btn.label}
                </Button>
              ))}
            </div>
          </div>
          {detail.conversationItems.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">{t('noConversation')}</p>
          ) : (
            <div className="flex flex-col gap-3">
              {detail.conversationItems.map((item) => {
                if (item.kind === 'comment') {
                  const isOwn =
                    Boolean(activeAccountLogin) &&
                    item.comment.author?.login.toLowerCase() === activeAccountLogin?.toLowerCase();
                  return (
                    <PullRequestCommentCard
                      key={item.id}
                      commentId={item.comment.id}
                      author={item.comment.author}
                      body={item.comment.body}
                      createdAt={item.comment.createdAt}
                      canModify={isOwn}
                      busy={busy}
                      locale={locale}
                      labels={commentLabels}
                      onUpdate={handleUpdateComment}
                      onDelete={handleDeleteComment}
                    />
                  );
                }
                if (item.kind === 'review_thread') {
                  return (
                    <PullRequestReviewThreadCard
                      key={item.id}
                      reviewThread={item.reviewThread}
                      busy={busy}
                      locale={locale}
                      labels={threadLabels}
                      onReply={handleReplyThread}
                      onToggleResolved={handleToggleResolved}
                    />
                  );
                }
                return (
                  <PullRequestReviewCard
                    key={item.id}
                    author={item.review.author}
                    state={item.review.decision}
                    verdictLabel={translateReviewState(t, item.review.decision)}
                    body={item.review.body}
                    submittedAt={item.review.submittedAt}
                    locale={locale}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
      <PullRequestComposer />
    </div>
  );
});
