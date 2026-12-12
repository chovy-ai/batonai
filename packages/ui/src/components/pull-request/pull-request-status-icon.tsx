import { memo } from 'react';
import {
  GitMerge,
  GitPullRequestArrow,
  GitPullRequestClosed,
  GitPullRequestDraft,
  TriangleAlert,
} from '../../icons';
import { cn } from '../../lib/cn';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { PullRequestStatusKind } from './pull-request-presentation';

export interface PullRequestStatusIconProps {
  readonly status: PullRequestStatusKind;
  readonly isDraft?: boolean;
  readonly hasConflicts?: boolean;
  readonly label?: string;
  readonly conflictLabel?: string;
  readonly className?: string;
}

function resolveVisual(status: PullRequestStatusKind, isDraft: boolean) {
  if (status === 'open' && isDraft) {
    return { Icon: GitPullRequestDraft, tone: 'text-muted-foreground' };
  }
  if (status === 'merged') {
    return { Icon: GitMerge, tone: 'text-pr-merged' };
  }
  if (status === 'closed') {
    return { Icon: GitPullRequestClosed, tone: 'text-destructive' };
  }
  return { Icon: GitPullRequestArrow, tone: 'text-success-foreground' };
}

export const PullRequestStatusIcon = memo(function PullRequestStatusIcon({
  status,
  isDraft = false,
  hasConflicts = false,
  label,
  conflictLabel,
  className,
}: PullRequestStatusIconProps) {
  const { Icon, tone } = resolveVisual(status, isDraft);
  const iconElement = (
    <span className={cn('inline-flex shrink-0 items-center gap-1', className)}>
      <Icon aria-label={label} className={cn('size-4 shrink-0', tone)} />
      {hasConflicts && status === 'open' && !isDraft ? (
        <TriangleAlert aria-label={conflictLabel} className="size-3.5 shrink-0 text-destructive" />
      ) : null}
    </span>
  );

  if (!label) {
    return iconElement;
  }

  return (
    <SharedTooltipTrigger
      label={hasConflicts && conflictLabel ? `${label} · ${conflictLabel}` : label}
    >
      {iconElement}
    </SharedTooltipTrigger>
  );
});
