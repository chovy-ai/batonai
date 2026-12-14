import { memo } from 'react';
import { CircleCheck, CircleDashed, CircleX } from '../../icons';
import { cn } from '../../lib/cn';
import {
  type PullRequestReviewOutcome,
  pullRequestReviewOutcomeFillClassName,
} from './pull-request-review-outcome';

export interface PullRequestReviewOutcomeAvatarBadgeProps {
  readonly outcome: PullRequestReviewOutcome;
  readonly stale?: boolean;
  readonly className?: string;
}

export const PullRequestReviewOutcomeAvatarBadge = memo(
  function PullRequestReviewOutcomeAvatarBadge({
    outcome,
    stale = false,
    className,
  }: PullRequestReviewOutcomeAvatarBadgeProps) {
    const Icon =
      outcome === 'approved'
        ? CircleCheck
        : outcome === 'changes-requested'
          ? CircleX
          : CircleDashed;

    return (
      <Icon
        aria-hidden
        strokeWidth={3}
        className={cn(
          'absolute -right-1 -bottom-1 size-3 text-background',
          pullRequestReviewOutcomeFillClassName(outcome),
          stale && 'opacity-50',
          className,
        )}
      />
    );
  },
);
