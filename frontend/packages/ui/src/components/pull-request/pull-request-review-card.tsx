import { memo } from 'react';
import { PullRequestCollapsedComment } from './pull-request-collapsed-comment';
import {
  PullRequestCommentCard,
  type PullRequestCommentCardLabels,
} from './pull-request-comment-card';
import type { PullRequestActorView } from './pull-request-presentation';
import { normalizePullRequestReviewOutcome } from './pull-request-review-outcome';

const DEFAULT_REVIEW_CARD_LABELS: PullRequestCommentCardLabels = {
  edit: 'Edit',
  delete: 'Delete',
  confirmDelete: 'Confirm delete',
  writeTab: 'Write',
  previewTab: 'Preview',
  save: 'Save',
  cancel: 'Cancel',
  placeholder: 'Leave a comment',
  emptyPreview: 'Nothing to preview.',
};

export interface PullRequestReviewCardProps {
  readonly reviewId?: number;
  readonly scopeKey?: string;
  readonly author?: PullRequestActorView;
  readonly state: string;
  readonly verdictLabel: string;
  readonly dismissedLabel?: string;
  readonly body: string;
  readonly submittedAt?: string;
  readonly htmlUrl?: string;
  readonly repoBaseUrl?: string;
  readonly locale?: string;
  readonly labels?: PullRequestCommentCardLabels;
  readonly onOpenExternal?: (url: string) => void;
}

export const PullRequestReviewCard = memo(function PullRequestReviewCard({
  reviewId = 0,
  scopeKey = '',
  author,
  state,
  verdictLabel,
  dismissedLabel,
  body,
  submittedAt = '',
  htmlUrl,
  repoBaseUrl,
  locale = 'en-US',
  labels = DEFAULT_REVIEW_CARD_LABELS,
  onOpenExternal,
}: PullRequestReviewCardProps) {
  const outcome = normalizePullRequestReviewOutcome(state);

  if (outcome === 'dismissed') {
    return (
      <PullRequestCollapsedComment
        openKey={`${scopeKey}:review:${reviewId}:${submittedAt}`}
        author={author}
        createdAt={submittedAt}
        htmlUrl={htmlUrl}
        repoBaseUrl={repoBaseUrl}
        statusLabel={dismissedLabel ?? verdictLabel}
        body={body}
        openOnHostLabel={labels.openOnHost}
        openProfileLabel={labels.openProfile}
        showFullLabel={labels.showFullComment}
        showLessLabel={labels.showLess}
        locale={locale}
        onOpenExternal={onOpenExternal}
      />
    );
  }

  return (
    <PullRequestCommentCard
      commentId={reviewId}
      scopeKey={`${scopeKey}:review`}
      author={author}
      body={body}
      createdAt={submittedAt}
      htmlUrl={htmlUrl}
      repoBaseUrl={repoBaseUrl}
      outcome={outcome}
      outcomeLabel={outcome ? verdictLabel : undefined}
      reviewStateLabel={outcome ? undefined : verdictLabel}
      locale={locale}
      labels={labels}
      onOpenExternal={onOpenExternal}
    />
  );
});
