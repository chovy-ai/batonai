import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';

export interface ActivityShimmerOverlayProps {
  readonly children: ReactNode;
  readonly active?: boolean;
  readonly className?: string;
}

export const ActivityShimmerOverlay = memo(function ActivityShimmerOverlay({
  children,
  active = true,
  className,
}: ActivityShimmerOverlayProps) {
  if (!active) {
    return null;
  }
  return (
    <span
      ref={observeVisibleAnimation}
      aria-hidden
      data-slot="activity-shimmer-overlay"
      className="live-activity-focus pointer-events-none absolute inset-0 flex items-center select-none"
    >
      <span className="live-activity-focus-counter flex w-full items-center">
        <span
          className={cn(
            'live-activity-focus-aligned flex w-full items-center text-foreground',
            className,
          )}
        >
          {children}
        </span>
      </span>
    </span>
  );
});
