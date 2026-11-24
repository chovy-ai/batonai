import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Skeleton } from '../skeleton/skeleton';

export interface KanbanColumnSkeletonProps {
  cards?: number;
  showHeader?: boolean;
  className?: string;
}

const cardSlots = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'] as const;

export const KanbanColumnSkeleton = memo(function KanbanColumnSkeleton({
  cards = 3,
  showHeader = true,
  className,
}: KanbanColumnSkeletonProps) {
  const count = Math.max(0, Math.min(cards, cardSlots.length));
  const visibleSlots = cardSlots.slice(0, count);

  return (
    <div
      aria-hidden="true"
      data-slot="kanban-column-skeleton"
      className={cn(
        'flex w-70 shrink-0 flex-col gap-2 rounded-lg bg-kanban-column px-3 py-2 inset-ring inset-ring-border/75',
        className,
      )}
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-2 px-1 py-1">
          <div className="flex w-32 items-center gap-2">
            <Skeleton shape="line" />
          </div>
          <div className="w-6">
            <Skeleton shape="line" />
          </div>
        </div>
      )}
      {visibleSlots.map((slot) => (
        <div
          key={slot}
          className="flex flex-col gap-2.5 rounded-lg border border-border bg-card px-2.5 py-3"
        >
          <div className="w-20">
            <Skeleton shape="line" />
          </div>
          <Skeleton shape="line" />
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="w-24">
              <Skeleton shape="line" />
            </div>
            <Skeleton shape="avatar" />
          </div>
        </div>
      ))}
    </div>
  );
});
