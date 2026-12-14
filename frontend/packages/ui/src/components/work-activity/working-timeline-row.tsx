import { memo, useEffect, useState } from 'react';
import { cn } from '../../lib/cn';
import { observeVisibleAnimation } from '../../lib/visible-animation';
import { ActivityShimmerOverlay } from './activity-shimmer';

export interface WorkingTimelineRowProps {
  readonly startedAt?: string;
  readonly compacting?: boolean;
  readonly label?: string;
  readonly workingPrefix?: string;
  readonly compactingLabel?: string;
  readonly className?: string;
}

function formatTimer(startedAt: string, nowMs: number): string {
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) {
    return '0:00';
  }
  const totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const WorkingTimelineRow = memo(function WorkingTimelineRow({
  startedAt,
  compacting = false,
  label,
  workingPrefix = 'Working for',
  compactingLabel = 'Compacting context…',
  className,
}: WorkingTimelineRowProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!startedAt) {
      return;
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt]);

  const resolvedLabel =
    label ??
    (compacting
      ? compactingLabel
      : startedAt
        ? `${workingPrefix} ${formatTimer(startedAt, nowMs)}`
        : 'Working…');

  return (
    <div
      data-slot="working-timeline-row"
      className={cn('border-b border-border/60 pt-1 pb-2', className)}
    >
      <div className="flex h-6 min-w-0 items-baseline gap-2 px-1 text-sm leading-relaxed tabular-nums text-muted-foreground">
        <span
          ref={compacting ? observeVisibleAnimation : undefined}
          className="relative shrink-0 overflow-hidden whitespace-nowrap"
        >
          {resolvedLabel}
          {compacting ? <ActivityShimmerOverlay>{resolvedLabel}</ActivityShimmerOverlay> : null}
        </span>
      </div>
    </div>
  );
});
