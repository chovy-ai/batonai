import { memo } from 'react';
import type { TimelineViewportLabels } from './timeline-viewport';

export interface TimelineViewportHistoryHeaderProps {
  readonly hasOlder: boolean;
  readonly loadingOlder: boolean;
  readonly loadOlderError?: string | null;
  readonly labels: TimelineViewportLabels;
  readonly onLoadOlder?: () => void;
  readonly onClick: () => void;
}

export const TimelineViewportHistoryHeader = memo(function TimelineViewportHistoryHeader({
  hasOlder,
  loadingOlder,
  loadOlderError,
  labels,
  onLoadOlder,
  onClick,
}: TimelineViewportHistoryHeaderProps) {
  if (!(hasOlder && onLoadOlder) && !loadOlderError) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1.5 pb-1 select-none">
      {hasOlder && onLoadOlder ? (
        <button
          type="button"
          disabled={loadingOlder}
          aria-label={labels.loadOlder}
          onClick={onClick}
          className="flex w-full cursor-pointer items-center gap-3 py-1.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default"
        >
          <span className="h-px flex-1 bg-border/70" aria-hidden />
          <span className="shrink-0">{loadingOlder ? labels.loadingOlder : labels.loadOlder}</span>
          <span className="h-px flex-1 bg-border/70" aria-hidden />
        </button>
      ) : null}
      {loadOlderError ? (
        <p role="status" className="wrap-anywhere text-center text-xs text-muted-foreground">
          {loadOlderError}
        </p>
      ) : null}
    </div>
  );
});
