import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Skeleton } from '../skeleton/skeleton';

const META_WIDTHS = ['w-24', 'w-28', 'w-20'] as const;

export interface PullRequestConversationGhostProps {
  readonly rows?: number;
  readonly ariaLabel?: string;
}

export const PullRequestConversationGhost = memo(function PullRequestConversationGhost({
  rows = 3,
  ariaLabel = 'Loading pull request conversation',
}: PullRequestConversationGhostProps) {
  return (
    <div role="status" aria-label={ariaLabel} className="space-y-4 py-2">
      {Array.from({ length: rows }, (_, index) => (
        <div key={String(index)} className="flex items-start gap-2">
          <Skeleton className="size-5 shrink-0 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className={cn('h-3 rounded-sm', META_WIDTHS[index % META_WIDTHS.length])} />
            <Skeleton className="h-3 w-full rounded-sm" />
            <Skeleton className="h-3 w-3/4 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
});
