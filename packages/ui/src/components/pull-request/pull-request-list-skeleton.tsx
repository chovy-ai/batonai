import { memo } from 'react';
import { cn } from '../../lib/cn';

const TITLE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3', 'w-2/5', 'w-3/5', 'w-1/2'] as const;
const META_WIDTHS = ['w-2/5', 'w-1/3', 'w-2/5', 'w-1/4', 'w-1/3', 'w-2/5', 'w-1/3'] as const;

export interface PullRequestListSkeletonProps {
  readonly rows?: number;
  readonly caption?: string;
  readonly label?: string;
}

export const PullRequestListSkeleton = memo(function PullRequestListSkeleton({
  rows = 7,
  caption,
  label = 'Loading pull requests',
}: PullRequestListSkeletonProps) {
  return (
    <output aria-label={caption ?? label} aria-busy="true" className="block space-y-0.5">
      {caption ? (
        <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{caption}</p>
      ) : null}
      <div className="space-y-0.5 motion-safe:animate-skeleton">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={`pr-skeleton-${index}`}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-3 py-2.5"
          >
            <span aria-hidden className="block size-4 rounded-full bg-muted-foreground/15" />
            <div className="min-w-0 space-y-1.5">
              <span
                aria-hidden
                className={cn(
                  'block h-4 rounded-sm bg-muted-foreground/15',
                  TITLE_WIDTHS[index % TITLE_WIDTHS.length],
                )}
              />
              <span
                aria-hidden
                className={cn(
                  'block h-3.5 rounded-sm bg-muted-foreground/15',
                  META_WIDTHS[index % META_WIDTHS.length],
                )}
              />
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <span aria-hidden className="block h-3 w-12 rounded-sm bg-muted-foreground/15" />
              <span aria-hidden className="block h-3 w-16 rounded-sm bg-muted-foreground/15" />
            </div>
          </div>
        ))}
      </div>
    </output>
  );
});
