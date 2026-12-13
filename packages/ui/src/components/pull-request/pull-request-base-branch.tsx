import { memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { GitMerge, Layers, TriangleAlert } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PullRequestBaseBranchFreshness {
  readonly behindBy: number | null;
  readonly canUpdate: boolean;
}

export interface PullRequestBaseBranchLabels {
  readonly behindSummary: string;
  readonly cleanMergeHint: string;
  readonly updateBranch: string;
  readonly stackedTooltip?: string;
}

export interface PullRequestBaseBranchProps {
  readonly baseBranch: string;
  readonly freshness?: PullRequestBaseBranchFreshness | null;
  readonly stacked?: boolean;
  readonly pending?: boolean;
  readonly hidden?: boolean;
  readonly iconClassName?: string;
  readonly labels?: PullRequestBaseBranchLabels;
  readonly onUpdateBranch?: () => void;
}

export const PullRequestBaseBranch = memo(function PullRequestBaseBranch({
  baseBranch,
  freshness = null,
  stacked = false,
  pending = false,
  hidden = false,
  iconClassName,
  labels,
  onUpdateBranch,
}: PullRequestBaseBranchProps) {
  const [open, setOpen] = useState(false);

  if (hidden && open) {
    setOpen(false);
  }

  const handleOpenChange = usePersistCallback((next: boolean) => {
    setOpen(next);
  });

  const handleUpdate = usePersistCallback(() => {
    setOpen(false);
    onUpdateBranch?.();
  });

  const labelContent = (
    <>
      {stacked ? <Layers aria-hidden className="size-3 shrink-0" /> : null}
      <code className="flex min-w-0">
        <MiddleTruncate value={baseBranch} showTitle={false} />
      </code>
    </>
  );

  if (freshness) {
    const summary =
      labels?.behindSummary ??
      (freshness.behindBy !== null
        ? `This branch is out-of-date with ${baseBranch} by ${freshness.behindBy} commits.`
        : `This branch is out-of-date with ${baseBranch}.`);
    const cleanHint = labels?.cleanMergeHint ?? 'Changes can be cleanly merged.';
    const updateLabel = labels?.updateBranch ?? 'Update branch';

    return (
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger
          openOnHover
          delay={0}
          closeDelay={120}
          render={
            <button
              type="button"
              aria-label={summary}
              className="inline-flex max-w-[40%] min-w-0 shrink-0 cursor-help items-center gap-1 rounded-sm text-warning-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            />
          }
        >
          {labelContent}
          <TriangleAlert aria-hidden className={cn('size-3.5 shrink-0', iconClassName)} />
        </PopoverTrigger>
        <PopoverPopup align="start" side="bottom" className="max-w-80" padding="compact">
          <p className="text-xs text-foreground">{summary}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{cleanHint}</p>
          {freshness.canUpdate && onUpdateBranch ? (
            <span className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button size="xs" variant="outline" disabled={pending} onClick={handleUpdate}>
                <GitMerge aria-hidden className="size-3" />
                <span>{updateLabel}</span>
              </Button>
            </span>
          ) : null}
        </PopoverPopup>
      </Popover>
    );
  }

  return (
    <SharedTooltipTrigger label={stacked ? (labels?.stackedTooltip ?? baseBranch) : baseBranch}>
      <span className="inline-flex max-w-[40%] min-w-0 shrink-0 items-center gap-1">
        {labelContent}
      </span>
    </SharedTooltipTrigger>
  );
});
