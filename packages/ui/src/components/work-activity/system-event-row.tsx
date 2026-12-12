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
        'flex items-start gap-2 rounded-xl border px-3 py-2 text-xs',
        kind === 'error'
          ? 'border-destructive/40 bg-destructive/8 text-destructive'
          : 'border-border bg-muted/40 text-muted-foreground',
        highlighted && 'ring-2 ring-ring',
      )}
    >
      {kind === 'error' ? (
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      ) : (
        <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        {detail ? <span className="whitespace-pre-wrap text-2xs opacity-90">{detail}</span> : null}
      </div>
    </div>
  );
});
