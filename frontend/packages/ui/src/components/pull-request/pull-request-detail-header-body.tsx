import { memo, type ReactNode } from 'react';
import { ArrowLeft, FileDiff } from '../../icons';
import { PullRequestMetaLine } from './pull-request-meta-line';

export interface PullRequestDetailHeaderBodyProps {
  readonly title: ReactNode;
  readonly author: ReactNode;
  readonly updated: ReactNode;
  readonly checkout?: ReactNode;
  readonly base: ReactNode;
  readonly head: ReactNode;
  readonly files: ReactNode;
  readonly diffStat: ReactNode;
  readonly branchArrowAriaLabel?: string;
}

export const PullRequestDetailHeaderBody = memo(function PullRequestDetailHeaderBody({
  title,
  author,
  updated,
  checkout,
  base,
  head,
  files,
  diffStat,
  branchArrowAriaLabel = 'receives changes from',
}: PullRequestDetailHeaderBodyProps) {
  return (
    <div className="col-span-2 mt-1 min-w-0 px-4 pb-4">
      {title}
      <div className="mt-2 flex min-h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <PullRequestMetaLine className="min-w-0 whitespace-nowrap">
          {author}
          {updated}
        </PullRequestMetaLine>
        {checkout}
      </div>
      <div className="mt-4 flex min-h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <span className="flex min-w-0 flex-1 items-center gap-1.5 font-mono text-xs text-muted-foreground">
          {base}
          <ArrowLeft aria-label={branchArrowAriaLabel} className="size-3.5 shrink-0 opacity-60" />
          {head}
        </span>
        <span className="ml-auto inline-flex shrink-0 items-baseline justify-end gap-2">
          <span className="inline-flex min-w-16 items-baseline justify-end gap-1.5 tabular-nums">
            <FileDiff aria-hidden className="size-3.5 self-center" />
            {files}
          </span>
          {diffStat}
        </span>
      </div>
    </div>
  );
});
