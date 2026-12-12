import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';

export interface ExecutionHistogramProps {
  readonly label: string;
  readonly maximum?: number;
  readonly samples: readonly {
    readonly id: string;
    readonly value: number;
    readonly label: string;
    readonly active?: boolean;
    readonly success?: boolean;
  }[];
}

/** Fixed 34px graph, normalized only against the values supplied by the caller. */
export const ExecutionHistogram = memo(function ExecutionHistogram({
  label,
  samples,
  maximum: suppliedMaximum,
}: ExecutionHistogramProps) {
  const maximum =
    suppliedMaximum && suppliedMaximum > 0
      ? suppliedMaximum
      : Math.max(...samples.map((sample) => sample.value), 1);
  return (
    <div
      role="img"
      aria-label={label}
      data-slot="execution-histogram"
      className="relative flex h-8.5 items-end justify-between gap-1.5 after:absolute after:-inset-x-0.5 after:-bottom-px after:h-px after:bg-divider"
    >
      {samples.map((sample) => (
        <Tooltip key={sample.id} content={sample.label}>
          <span
            className={cn(
              'min-w-1.5 max-w-1.5 flex-1 rounded-(--baton-radius-chart-bar)',
              sample.active
                ? 'bg-accent'
                : sample.success
                  ? 'bg-success-foreground/52'
                  : 'bg-muted-foreground/26',
            )}
            style={{ height: `${Math.min(100, Math.max(6, (sample.value / maximum) * 100))}%` }}
          />
        </Tooltip>
      ))}
    </div>
  );
});
