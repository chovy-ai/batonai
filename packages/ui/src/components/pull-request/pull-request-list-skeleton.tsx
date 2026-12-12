import { memo } from 'react';
import { Skeleton } from '../skeleton/skeleton';

const SKELETON_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

export interface PullRequestListSkeletonProps {
  readonly label?: string;
}

export const PullRequestListSkeleton = memo(function PullRequestListSkeleton({
  label,
}: PullRequestListSkeletonProps) {
  return (
    <output className="flex flex-col gap-2 p-3" aria-busy="true" aria-label={label}>
      {SKELETON_KEYS.map((key) => (
        <div key={key} className="flex items-start gap-2.5 rounded-md px-2.5 py-2">
          <Skeleton className="mt-0.5 size-4 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-4 w-3/4 rounded-sm" />
            <Skeleton className="h-3 w-1/2 rounded-sm" />
          </div>
        </div>
      ))}
    </output>
  );
});
