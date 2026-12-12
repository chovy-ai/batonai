import { memo, useEffect, useRef } from 'react';
import { cn } from '../../lib/cn';
import { formatDurationMs, formatElapsedFromIso } from './elapsed-time';

export interface LiveElapsedTextProps {
  readonly startedAt?: string;
  readonly running?: boolean;
  readonly durationMs?: number;
  readonly className?: string;
}

export const LiveElapsedText = memo(function LiveElapsedText({
  startedAt,
  running = false,
  durationMs,
  className,
}: LiveElapsedTextProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const node = spanRef.current;
    if (!node) {
      return;
    }
    if (!running || !startedAt) {
      node.textContent = formatDurationMs(durationMs);
      return;
    }
    const update = () => {
      node.textContent = formatElapsedFromIso(startedAt, Date.now());
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [durationMs, running, startedAt]);

  const initialText =
    running && startedAt
      ? formatElapsedFromIso(startedAt, Date.now())
      : formatDurationMs(durationMs);

  if (!running && !initialText) {
    return null;
  }
  if (running && !startedAt) {
    return null;
  }

  return (
    <span
      ref={spanRef}
      data-slot="live-elapsed-text"
      className={cn('shrink-0 text-xs tabular-nums text-muted-foreground', className)}
    >
      {initialText}
    </span>
  );
});
