import { memo } from 'react';
import { CircleCheck, CircleDashed, CircleX } from '../../icons';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import {
  type PullRequestReviewOutcome,
  pullRequestReviewOutcomeBadgeVariant,
} from './pull-request-review-outcome';

export interface PullRequestReviewOutcomeBadgeProps {
  readonly outcome: PullRequestReviewOutcome;
  readonly label: string;
  readonly className?: string;
}

function renderOutcomeIcon(outcome: PullRequestReviewOutcome) {
  if (outcome === 'approved') {
    return <CircleCheck aria-hidden className="size-3 shrink-0" />;
  }
  if (outcome === 'changes-requested') {
    return <CircleX aria-hidden className="size-3 shrink-0" />;
  }
  return <CircleDashed aria-hidden className="size-3 shrink-0" />;
}

export const PullRequestReviewOutcomeBadge = memo(function PullRequestReviewOutcomeBadge({
  outcome,
  label,
  className,
}: PullRequestReviewOutcomeBadgeProps) {
  return (
    <Badge
      size="sm"
      variant={pullRequestReviewOutcomeBadgeVariant(outcome)}
      className={cn('gap-1', className)}
    >
      {renderOutcomeIcon(outcome)}
      <span>{label}</span>
    </Badge>
  );
});
