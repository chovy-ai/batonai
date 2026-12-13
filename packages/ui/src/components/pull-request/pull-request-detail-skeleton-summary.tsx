import { memo } from 'react';
import { ChevronRight, Tag, UserPlus, Users } from '../../icons';
import { Button } from '../button/button';
import { Skeleton } from '../skeleton/skeleton';
import { PullRequestLabelChip } from './pull-request-label-chip';
import type { PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestDetailSkeletonSummaryProps {
  readonly labels?: readonly PullRequestLabelView[];
  readonly reviewersHeading: string;
  readonly labelsHeading: string;
  readonly noLabels: string;
  readonly descriptionHeading: string;
}

export const PullRequestDetailSkeletonSummary = memo(function PullRequestDetailSkeletonSummary({
  labels,
  reviewersHeading,
  labelsHeading,
  noLabels,
  descriptionHeading,
}: PullRequestDetailSkeletonSummaryProps) {
  return (
    <div tabIndex={-1} className="min-h-0 flex-1 overflow-hidden outline-none">
      <section className="px-4 pt-2.5 pb-1">
        <div className="space-y-2">
          <div className="grid min-h-7 min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs sm:min-h-6">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Users aria-hidden className="size-3.5" />
              <span>{reviewersHeading}</span>
            </span>
            <span className="flex min-w-0 items-center gap-1.5 text-foreground">
              <Skeleton className="h-3 w-10 rounded-sm" />
              <Button size="icon-xs" variant="ghost" disabled aria-label={reviewersHeading}>
                <UserPlus aria-hidden className="size-3.5" />
              </Button>
            </span>
          </div>
          <div className="grid min-h-7 min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs sm:min-h-6">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Tag aria-hidden className="size-3.5" />
              <span>{labelsHeading}</span>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-1 text-foreground">
              {labels ? (
                labels.length > 0 ? (
                  labels.map((item) => (
                    <PullRequestLabelChip
                      key={item.name}
                      label={item}
                      size="default"
                      className="max-w-48"
                    />
                  ))
                ) : (
                  <span className="text-muted-foreground">{noLabels}</span>
                )
              ) : (
                <>
                  <Skeleton className="h-4.5 w-24 rounded-sm" />
                  <Skeleton className="h-4.5 w-20 rounded-sm" />
                </>
              )}
              <Button size="icon-xs" variant="ghost" disabled aria-label={labelsHeading}>
                <Tag aria-hidden className="size-3.5" />
              </Button>
            </span>
          </div>
        </div>
      </section>

      <section>
        <div className="sticky top-0 z-10 flex w-full items-center bg-background pr-4">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-3 text-left text-xs font-medium text-muted-foreground">
            <span>{descriptionHeading}</span>
            <ChevronRight aria-hidden className="size-3.5 rotate-90 text-muted-foreground/60" />
          </div>
        </div>
        <div className="space-y-3 px-4 pb-4">
          <Skeleton className="h-5 w-40 rounded-sm" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-full rounded-sm" />
            <Skeleton className="h-4 w-11/12 rounded-sm" />
            <Skeleton className="h-4 w-4/5 rounded-sm" />
            <Skeleton className="h-4 w-2/3 rounded-sm" />
          </div>
        </div>
      </section>
    </div>
  );
});
