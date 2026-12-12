import { memo } from 'react';
import { Skeleton } from '../skeleton/skeleton';

export interface PullRequestDetailSkeletonProps {
  readonly label?: string;
}

export const PullRequestDetailSkeleton = memo(function PullRequestDetailSkeleton({
  label,
}: PullRequestDetailSkeletonProps) {
  return (
    <output className="flex flex-1 flex-col gap-4 p-6" aria-busy="true" aria-label={label}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-40 rounded-sm" />
        <Skeleton className="h-7 w-3/4 rounded-sm" />
        <Skeleton className="h-4 w-1/2 rounded-sm" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-7 w-20 rounded-md" />
        <Skeleton className="h-7 w-20 rounded-md" />
        <Skeleton className="h-7 w-20 rounded-md" />
      </div>
      <Skeleton className="h-32 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </output>
  );
});
