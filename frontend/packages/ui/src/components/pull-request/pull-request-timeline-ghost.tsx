import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Skeleton } from '../skeleton/skeleton';

const TITLE_WIDTHS = ['w-56', 'w-44', 'w-64', 'w-48', 'w-60', 'w-40'] as const;

export interface PullRequestTimelineGhostProps {
  readonly rows?: number;
  readonly ariaLabel?: string;
}

export const PullRequestTimelineGhost = memo(function PullRequestTimelineGhost({
  rows = 6,
  ariaLabel = 'Loading timeline',
}: PullRequestTimelineGhostProps) {
  return (
    <div role="status" aria-label={ariaLabel} className="px-4 py-5">
      <div className="relative mx-auto w-full max-w-3xl">
        <div className="relative ml-2 border-l border-border/70 pl-5">
          {Array.from({ length: rows }, (_, index) => (
            <div key={String(index)} className="relative pb-5">
              <Skeleton className="absolute top-1 -left-[1.55rem] size-2 rounded-full" />
              <Skeleton
                className={cn('h-3.5 rounded-sm', TITLE_WIDTHS[index % TITLE_WIDTHS.length])}
              />
              <Skeleton className="mt-1.5 h-3 w-16 rounded-sm" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});
