import { memo } from 'react';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestActorAvatar } from './pull-request-actor-avatar';
import type { PullRequestActorView, PullRequestReviewKind } from './pull-request-presentation';
import {
  type PullRequestReviewOutcome,
  pullRequestReviewOutcomeRingClassName,
} from './pull-request-review-outcome';
import { PullRequestReviewOutcomeAvatarBadge } from './pull-request-review-outcome-avatar-badge';

export interface PullRequestReviewerItem {
  readonly actor: PullRequestActorView;
  readonly verdict: PullRequestReviewKind;
  readonly outcome?: PullRequestReviewOutcome | null;
  readonly stale?: boolean;
  readonly verdictLabel?: string;
}

export interface PullRequestReviewerListProps {
  readonly reviewers: readonly PullRequestReviewerItem[];
  readonly emptyLabel: string;
}

function resolveOutcome(item: PullRequestReviewerItem): PullRequestReviewOutcome | null {
  if (item.outcome !== undefined) {
    return item.outcome;
  }
  if (item.verdict === 'approved') {
    return 'approved';
  }
  if (item.verdict === 'changes_requested') {
    return 'changes-requested';
  }
  return null;
}

export const PullRequestReviewerList = memo(function PullRequestReviewerList({
  reviewers,
  emptyLabel,
}: PullRequestReviewerListProps) {
  if (reviewers.length === 0) {
    return <span className="text-muted-foreground">{emptyLabel}</span>;
  }

  return (
    <span className="flex items-center -space-x-1">
      {reviewers.map((item) => {
        const login = item.actor.login || 'ghost';
        const outcome = resolveOutcome(item);
        const stale = Boolean(item.stale);
        const tooltipLabel =
          outcome && item.verdictLabel ? `${login}: ${item.verdictLabel}` : login;
        return (
          <SharedTooltipTrigger key={login.toLowerCase()} label={tooltipLabel} side="bottom">
            <span
              className={cn(
                'relative inline-flex rounded-full bg-background hover:z-10',
                outcome
                  ? pullRequestReviewOutcomeRingClassName(outcome, stale)
                  : 'ring-2 ring-background',
              )}
            >
              <PullRequestActorAvatar actor={item.actor} className="size-5" />
              <span className="sr-only">{login}</span>
              {outcome ? (
                <>
                  <PullRequestReviewOutcomeAvatarBadge outcome={outcome} stale={stale} />
                  {item.verdictLabel ? <span className="sr-only">{item.verdictLabel}</span> : null}
                </>
              ) : null}
            </span>
          </SharedTooltipTrigger>
        );
      })}
    </span>
  );
});
