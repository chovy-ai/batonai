import { memo } from 'react';
import { CircleAlert, Sparkles } from '../../icons';
import { cn } from '../../lib/cn';

export interface SystemEventRowProps {
  readonly kind: 'compaction' | 'error';
  readonly title: string;
  readonly detail?: string;
  readonly highlighted?: boolean;
}

export const SystemEventRow = memo(function SystemEventRow({
  kind,
  title,
  detail,
  highlighted = false,
}: SystemEventRowProps) {
  return (
    <div
      data-slot="system-event-row"
      className={cn(
        'flex min-w-0 items-center gap-2 py-2 text-2xs text-muted-foreground',
        kind === 'error' && 'text-destructive',
        highlighted && 'rounded-md bg-accent/40 px-2 ring-1 ring-ring',
      )}
    >
      <span aria-hidden className="h-px flex-1 bg-border/70" />
      <span className="flex min-w-0 flex-wrap items-center justify-center gap-1.5 rounded-full px-2 py-0.5 text-center">
        <span className="inline-flex items-center gap-1.5 font-medium">
          {kind === 'error' ? (
            <CircleAlert className="size-3 shrink-0" aria-hidden />
          ) : (
            <Sparkles className="size-3 shrink-0" aria-hidden />
          )}
          <span>{title}</span>
        </span>
        {detail ? <span className="max-w-96 truncate opacity-75">{`·\u00a0${detail}`}</span> : null}
      </span>
      <span aria-hidden className="h-px flex-1 bg-border/70" />
    </div>
  );
});
