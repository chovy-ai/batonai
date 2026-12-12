import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface StandalonePageProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly withDragRegion?: boolean;
}

export const StandalonePage = memo(function StandalonePage({
  children,
  className,
  withDragRegion = false,
}: StandalonePageProps) {
  const content = (
    // The page owns scrolling because root cannot scroll; safe centering keeps oversized cards top-aligned.
    <div
      data-slot="standalone-page"
      className={cn(
        'surface-grain flex min-h-0 flex-1 items-center-safe justify-center overflow-y-auto scrollbar-gutter-both bg-background px-4 py-10 text-foreground sm:px-6',
        !withDragRegion && 'h-full',
        className,
      )}
    >
      <section
        data-slot="standalone-page-card"
        className="dialog-glass w-full max-w-xl rounded-2xl border p-6"
      >
        {children}
      </section>
    </div>
  );

  if (!withDragRegion) {
    return content;
  }

  return (
    <div className="surface-grain flex h-full flex-col bg-background text-foreground">
      <div
        aria-hidden="true"
        data-slot="standalone-page-drag-region"
        className="baton-drag-region h-(--baton-workspace-topbar-height) shrink-0"
      />
      {content}
    </div>
  );
});
