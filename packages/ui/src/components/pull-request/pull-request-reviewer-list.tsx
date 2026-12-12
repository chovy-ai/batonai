import { memo } from 'react';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import type { PullRequestActorView, PullRequestReviewKind } from './pull-request-presentation';
import { PullRequestReviewBadge } from './pull-request-review-badge';

export interface PullRequestReviewerItem {
  readonly actor: PullRequestActorView;
  readonly verdict: PullRequestReviewKind;
  readonly verdictLabel?: string;
}

export interface PullRequestReviewerListProps {
  readonly reviewers: readonly PullRequestReviewerItem[];
  readonly emptyLabel: string;
}

export const PullRequestReviewerList = memo(function PullRequestReviewerList({
  reviewers,
  emptyLabel,
}: PullRequestReviewerListProps) {
  if (reviewers.length === 0) {
    return <span className="text-xs text-muted-foreground">{emptyLabel}</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {reviewers.map((item) => (
        <span
          key={item.actor.login.toLowerCase()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-foreground"
        >
          <PullRequestActorAvatar actor={item.actor} className="size-3.5" />
          <span className="max-w-28 truncate">{item.actor.login}</span>
          <PullRequestReviewBadge status={item.verdict} label={item.verdictLabel} />
        </span>
      ))}
    </div>
  );
});
