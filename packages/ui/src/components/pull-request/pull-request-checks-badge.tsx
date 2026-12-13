import { memo } from 'react';
import { CircleCheck, CircleDashed, CircleDot, CircleX, OctagonX } from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Spinner } from '../spinner/spinner';
import type { PullRequestChecksKind } from './pull-request-presentation';

export interface PullRequestChecksBadgeProps {
  readonly status: PullRequestChecksKind;
  readonly label?: string;
  readonly className?: string;
}

export const PullRequestChecksBadge = memo(function PullRequestChecksBadge({
  status,
  label,
  className,
}: PullRequestChecksBadgeProps) {
  if (status === 'none') {
    return null;
  }

  const glyph = (() => {
    switch (status) {
      case 'passed':
        return <CircleCheck aria-hidden className={cn('size-3.5 text-pr-open', className)} />;
      case 'failed':
        return <CircleX aria-hidden className={cn('size-3.5 text-destructive', className)} />;
      case 'cancelled':
        return (
          <OctagonX aria-hidden className={cn('size-3.5 text-muted-foreground/70', className)} />
        );
      case 'running':
        return <Spinner aria-hidden className={cn('size-3.5 text-pr-check-running', className)} />;
      case 'pending':
        return (
          <CircleDot aria-hidden className={cn('size-3.5 text-pr-check-pending', className)} />
        );
      default:
        return (
          <CircleDashed
            aria-hidden
            className={cn('size-3.5 text-muted-foreground/70', className)}
          />
        );
    }
  })();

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
