import { memo, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronRight, CircleAlert, ListChecks } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { WorkItemRow, type WorkItemView } from './work-item-row';

export interface WorkActivityGroupProps {
  readonly summary: string;
  readonly status: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  readonly startedAt?: string;
  readonly items: readonly WorkItemView[];
  readonly highlighted?: boolean;
  readonly onPreviewImage?: (src: string, alt?: string) => void;
}

function formatElapsed(startedAt: string, nowMs: number): string {
  const startMs = Date.parse(startedAt);
  if (Number.isNaN(startMs)) {
    return '';
  }
  const seconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `${minutes}m ${rem}s`;
}

export const WorkActivityGroup = memo(function WorkActivityGroup({
  summary,
  status,
  startedAt,
  items,
  highlighted = false,
  onPreviewImage,
}: WorkActivityGroupProps) {
  const [expanded, setExpanded] = useState(status === 'in_progress');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const toggleExpanded = usePersistCallback(() => setExpanded((prev) => !prev));

  useEffect(() => {
    if (status !== 'in_progress' || !startedAt) {
      return;
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [startedAt, status]);

  const isRunning = status === 'in_progress';
  const elapsed = isRunning && startedAt ? formatElapsed(startedAt, nowMs) : '';

  return (
    <section
      data-slot="work-activity-group"
      className={cn(
        'flex min-w-0 flex-col pb-1',
        highlighted && 'rounded-md bg-accent/40 ring-1 ring-ring',
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className="group/worklog flex min-h-6 w-full cursor-pointer items-center gap-1.5 rounded-md px-0.5 py-0.5 text-left text-sm leading-relaxed select-none transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-6 shrink-0 items-center justify-center" aria-hidden>
          {isRunning ? (
            <Spinner className="size-3.5 text-info" />
          ) : status === 'failed' ? (
            <CircleAlert className="size-3.5 text-tool-error-icon" />
          ) : (
            <ListChecks className="size-3.5 text-icon-muted" />
          )}
        </span>
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-secondary-label transition-colors group-hover/worklog:text-foreground',
            isRunning && 'live-tool-shine',
          )}
        >
          {summary}
        </span>
        {elapsed ? (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{elapsed}</span>
        ) : null}
        <ChevronRight
          aria-hidden
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground/70 transition-transform',
            expanded && 'rotate-90',
          )}
        />
      </button>

      {expanded ? (
        <div className="ms-2.5 flex min-w-0 flex-col border-l border-border/50 pl-2">
          {items.map((item) => (
            <WorkItemRow key={item.id} item={item} onPreviewImage={onPreviewImage} />
          ))}
        </div>
      ) : null}
    </section>
  );
});
