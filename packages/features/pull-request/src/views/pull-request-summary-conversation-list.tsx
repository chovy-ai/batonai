import { useTranslator } from '@batonai/ui';
import {
  Button,
  PullRequestCommentCard,
  type PullRequestCommentCardLabels,
  PullRequestReviewCard,
  PullRequestReviewThreadCard,
  type PullRequestReviewThreadCardLabels,
} from '@batonai/ui/components';
import { memo } from 'react';
import type { PullRequestConversationItem } from '../pull-request/contract/pull-request.interface';
import { pullRequestMessages } from './pull-request-i18n';
import { translateReviewState } from './pull-request-view-labels';

export interface PullRequestSummaryConversationListProps {
  readonly prKey: string;
  readonly repoBaseUrl?: string;
  readonly activeAccountLogin?: string;
  readonly items: readonly PullRequestConversationItem[];
  readonly order: 'newest' | 'oldest';
  readonly hiddenCount: number;
  readonly shownCount: number;
  readonly pageSize: number;
  readonly busy: boolean;
  readonly locale: string;
  readonly commentLabels: PullRequestCommentCardLabels;
  readonly threadLabels: PullRequestReviewThreadCardLabels;
  readonly onShowOlder: () => void;
  readonly onShowRecent: () => void;
  readonly onUpdateComment: (id: number, body: string) => Promise<boolean>;
  readonly onDeleteComment: (id: number) => Promise<boolean>;
  readonly onReplyThread: (nativeRef: string, body: string) => Promise<boolean>;
  readonly onToggleResolved: (nativeRef: string, resolved: boolean) => Promise<boolean>;
  readonly onOpenExternalUrl?: (url: string) => void;
}

export const PullRequestSummaryConversationList = memo(function PullRequestSummaryConversationList({
  prKey,
  repoBaseUrl,
  activeAccountLogin,
  items,
  order,
  hiddenCount,
  shownCount,
  pageSize,
  busy,
  locale,
  commentLabels,
  threadLabels,
  onShowOlder,
  onShowRecent,
  onUpdateComment,
  onDeleteComment,
  onReplyThread,
  onToggleResolved,
  onOpenExternalUrl,
}: PullRequestSummaryConversationListProps) {
  const t = useTranslator(pullRequestMessages);

  const showOlderButton =
    hiddenCount > 0 ? (
      <Button size="sm" variant="outline" className="w-full" onClick={onShowOlder}>
        {t('showOlderConversations', {
          shown: Math.min(hiddenCount, pageSize),
          hidden: hiddenCount,
        })}
      </Button>
    ) : null;

  return (
    <div className="space-y-3">
      {order === 'oldest' ? showOlderButton : null}
      {items.map((item) => {
        if (item.kind === 'comment') {
          const isOwn =
            Boolean(activeAccountLogin) &&
            item.comment.author?.login.toLowerCase() === activeAccountLogin?.toLowerCase();
          return (
            <PullRequestCommentCard
              key={item.id}
              commentId={item.comment.id}
              scopeKey={prKey}
              author={item.comment.author}
              body={item.comment.body}
              createdAt={item.comment.createdAt}
              updatedAt={item.comment.updatedAt}
              htmlUrl={item.comment.htmlUrl || undefined}
              repoBaseUrl={repoBaseUrl}
              canModify={isOwn}
              busy={busy}
              locale={locale}
              labels={commentLabels}
              onUpdate={onUpdateComment}
              onDelete={onDeleteComment}
              onOpenExternal={onOpenExternalUrl}
            />
          );
        }
        if (item.kind === 'review_thread') {
          return (
            <PullRequestReviewThreadCard
              key={item.id}
              reviewThread={item.reviewThread}
              scopeKey={prKey}
              repoBaseUrl={repoBaseUrl}
              busy={busy}
              locale={locale}
              labels={threadLabels}
              onReply={onReplyThread}
              onToggleResolved={onToggleResolved}
              onOpenExternal={onOpenExternalUrl}
            />
          );
        }
        return (
          <PullRequestReviewCard
            key={item.id}
            reviewId={item.review.id}
            scopeKey={prKey}
            author={item.review.author}
            state={item.review.decision}
            verdictLabel={translateReviewState(t, item.review.decision)}
            dismissedLabel={t('reviewDismissed')}
            body={item.review.body}
            submittedAt={item.review.submittedAt}
            htmlUrl={item.review.htmlUrl || undefined}
            repoBaseUrl={repoBaseUrl}
            locale={locale}
            labels={commentLabels}
            onOpenExternal={onOpenExternalUrl}
          />
        );
      })}
      {order === 'newest' ? showOlderButton : null}
      {shownCount > pageSize ? (
        <Button size="sm" variant="ghost" className="w-full" onClick={onShowRecent}>
          {t('showOnlyRecentConversations', { count: pageSize })}
        </Button>
      ) : null}
    </div>
  );
});
