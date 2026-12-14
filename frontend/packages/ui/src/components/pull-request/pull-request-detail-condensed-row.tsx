import { memo, type ReactNode } from 'react';
import { ArrowLeft, FileDiff } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface PullRequestDetailCondensedRowProps {
  readonly authorAvatar: ReactNode;
  readonly updated: ReactNode;
  readonly base: ReactNode;
  readonly headBranch: string;
  readonly changedFiles: number;
  readonly changedFilesAriaLabel?: string;
  readonly branchArrowAriaLabel?: string;
  readonly diffStat: ReactNode;
}

export const PullRequestDetailCondensedRow = memo(function PullRequestDetailCondensedRow({
  authorAvatar,
  updated,
  base,
  headBranch,
  changedFiles,
  changedFilesAriaLabel,
  branchArrowAriaLabel = 'receives changes from',
  diffStat,
}: PullRequestDetailCondensedRowProps) {
  return (
    <div className="col-span-2 min-w-0 px-4 pt-1 pb-2">
      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 shrink items-center gap-1.5 overflow-hidden text-xs text-muted-foreground">
          {authorAvatar}
          <span className="shrink-0">{updated}</span>
        </span>
        <span aria-hidden className="h-3 w-px shrink-0 bg-border/70" />
        <span className="flex min-w-0 flex-1 items-center gap-1.5 font-mono text-2xs text-muted-foreground">
          {base}
          <ArrowLeft aria-label={branchArrowAriaLabel} className="size-3 shrink-0 opacity-60" />
          <SharedTooltipTrigger label={headBranch}>
            <code className="flex min-w-0 flex-1">
              <MiddleTruncate value={headBranch} showTitle={false} />
            </code>
          </SharedTooltipTrigger>
        </span>
        <span className="ml-auto inline-flex shrink-0 items-baseline justify-end gap-2 text-2xs">
          <span className="inline-flex items-baseline gap-1 tabular-nums">
            <FileDiff aria-hidden className="size-3 self-center" />
            <span aria-hidden="true">{changedFiles.toLocaleString()}</span>
            <span className="sr-only">
              {changedFilesAriaLabel ?? `${changedFiles} changed files`}
            </span>
          </span>
          {diffStat}
        </span>
      </div>
    </div>
  );
});
