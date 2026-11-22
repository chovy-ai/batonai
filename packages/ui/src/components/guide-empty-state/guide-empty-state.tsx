import { memo, type ReactNode, useId } from 'react';
import { Skeleton } from '../skeleton/skeleton';

export interface GuideEmptyStateProps {
  label: string;
  title: string;
  description: ReactNode;
  action: ReactNode;
  illustration: ReactNode;
}

const skeletonRows = [0, 1, 2, 3, 4, 5, 6, 7];

export const GuideEmptyState = memo(function GuideEmptyState({
  label,
  title,
  description,
  action,
  illustration,
}: GuideEmptyStateProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-slot="guide-empty-state"
      className="@container relative isolate grid min-h-80 overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 mask-b-from-0% mask-b-to-100% opacity-60"
      >
        {skeletonRows.map((row) => (
          <div
            key={row}
            className="flex h-(--baton-row-height) items-center gap-3 border-b border-border px-5"
          >
            <div className="scale-75">
              <Skeleton shape="avatar" />
            </div>
            <div className="w-24">
              <Skeleton />
            </div>
            <div className="ml-auto w-16">
              <Skeleton />
            </div>
            <div className="w-16">
              <Skeleton />
            </div>
          </div>
        ))}
      </div>
      <div className="mx-auto grid w-full max-w-4xl content-center items-center gap-6 px-6 py-10 @3xl:grid-cols-2 @3xl:gap-10">
        <div className="min-w-0">
          <p className="text-caption font-medium text-muted-foreground">{label}</p>
          <h2 id={titleId} className="mt-2 text-display font-semibold">
            {title}
          </h2>
          <div className="mt-2 text-body text-muted-foreground">{description}</div>
          <div className="mt-4">{action}</div>
        </div>
        {illustration}
      </div>
    </section>
  );
});
