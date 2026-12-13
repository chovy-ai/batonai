import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowDownUp, CircleCheck, GitCommitHorizontal, MessageSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestMetaLine } from './pull-request-meta-line';

export interface PullRequestDetailTimelineControlsProps {
  readonly commentCount: number;
  readonly commitCount: number;
  readonly approvalCount: number;
  readonly order: 'newest' | 'oldest';
  readonly activityLoading?: boolean;
  readonly activityError?: boolean;
  readonly newestLabel: string;
  readonly oldestLabel: string;
  readonly toggleAriaLabel: string;
  readonly onToggleOrder: () => void;
}

export const PullRequestDetailTimelineControls = memo(function PullRequestDetailTimelineControls({
  commentCount,
  commitCount,
  approvalCount,
  order,
  activityLoading = false,
  activityError = false,
  newestLabel,
  oldestLabel,
  toggleAriaLabel,
  onToggleOrder,
}: PullRequestDetailTimelineControlsProps) {
  const handleToggle = usePersistCallback(() => {
    onToggleOrder();
  });

  const formatStat = (count: number) =>
    activityError ? '-' : activityLoading ? '…' : count.toLocaleString();

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      <PullRequestMetaLine
        className={cn(
          'whitespace-nowrap text-2xs transition-opacity',
          (activityLoading || activityError) && 'opacity-35',
        )}
      >
        <span className="inline-flex items-center gap-1 tabular-nums">
          <MessageSquare aria-hidden className="size-3" />
          <span>{formatStat(commentCount)}</span>
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <GitCommitHorizontal aria-hidden className="size-3" />
          <span>{formatStat(commitCount)}</span>
        </span>
        {approvalCount > 0 && !activityError ? (
          <span className="inline-flex items-center gap-1 text-success-foreground tabular-nums">
            <CircleCheck aria-hidden className="size-3" />
            <span>{approvalCount.toLocaleString()}</span>
          </span>
        ) : null}
      </PullRequestMetaLine>
      <SharedTooltipTrigger label={toggleAriaLabel}>
        <Button size="xs" variant="ghost-muted" onClick={handleToggle}>
          <ArrowDownUp aria-hidden className="size-3" />
          <span>{order === 'newest' ? newestLabel : oldestLabel}</span>
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
});
