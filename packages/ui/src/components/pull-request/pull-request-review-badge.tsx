import { memo } from 'react';
import { UserCheck, UserRound, UserRoundX } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { PullRequestReviewKind } from './pull-request-presentation';

export interface PullRequestReviewBadgeProps {
  readonly status: PullRequestReviewKind;
  readonly label?: string;
  readonly className?: string;
}

export const PullRequestReviewBadge = memo(function PullRequestReviewBadge({
  status,
  label,
  className,
}: PullRequestReviewBadgeProps) {
  if (status === 'none') {
    return null;
  }

  const glyph = (() => {
    switch (status) {
      case 'approved':
        return (
          <UserCheck aria-hidden className={cn('size-3.5 text-success-foreground', className)} />
        );
      case 'changes_requested':
        return (
          <UserRoundX aria-hidden className={cn('size-3.5 text-warning-foreground', className)} />
        );
      case 'pending':
        return (
          <UserRound aria-hidden className={cn('size-3.5 text-muted-foreground/60', className)} />
        );
      default:
        return null;
    }
  })();

  if (!glyph) {
    return null;
  }

  if (!label) {
    return <span className="inline-flex shrink-0 items-center">{glyph}</span>;
  }

  return (
    <SharedTooltipTrigger label={label}>
      <span className="inline-flex shrink-0 items-center">
        {glyph}
        <span className="sr-only">{label}</span>
      </span>
    </SharedTooltipTrigger>
  );
});
