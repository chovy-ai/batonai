import { memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowDownUp, CircleCheck, GitCommitHorizontal, MessageSquare } from '../../icons';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { PullRequestMetaLine } from './pull-request-meta-line';

export interface PullRequestDetailTimelineControlsProps {
  readonly commentCount: number;
  readonly commitCount: number;
  readonly approvalCount: number;
  readonly order: 'newest' | 'oldest';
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
  newestLabel,
  oldestLabel,
  toggleAriaLabel,
  onToggleOrder,
}: PullRequestDetailTimelineControlsProps) {
  const handleToggle = usePersistCallback(() => {
    onToggleOrder();
  });

  return (
    <div className="ml-auto flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      <PullRequestMetaLine className="whitespace-nowrap text-2xs">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <MessageSquare aria-hidden className="size-3" />
          <span>{commentCount.toLocaleString()}</span>
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums">
          <GitCommitHorizontal aria-hidden className="size-3" />
          <span>{commitCount.toLocaleString()}</span>
        </span>
        {approvalCount > 0 ? (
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
