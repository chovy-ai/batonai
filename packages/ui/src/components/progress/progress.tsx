import { Progress as Primitive } from 'radix-ui';
import { memo, useMemo } from 'react';
import { cn } from '../../lib/cn';

interface ProgressProps {
  label: string;
  value?: number | null;
  max?: number;
  variant?: 'bar' | 'bar-only' | 'ring' | 'inline-ring' | 'icon-ring';
}

const ProgressRing = memo(function ProgressRing({
  percent,
  compact,
}: {
  percent: number | null;
  compact?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 80"
      className={cn(
        compact ? 'size-3.5 shrink-0' : 'size-full',
        percent === null && 'motion-safe:animate-spin',
      )}
      fill="none"
      strokeWidth={compact ? 10 : 6}
    >
      <circle cx="40" cy="40" r="35" className={compact ? 'stroke-border' : 'stroke-muted'} />
      {percent !== 0 && (
        <circle
          cx="40"
          cy="40"
          r="35"
          pathLength="100"
          transform="rotate(-90 40 40)"
          strokeLinecap="round"
          strokeDasharray={percent === null ? '25 75' : 100}
          strokeDashoffset={percent === null ? undefined : 100 - percent}
          className="stroke-accent motion-safe:transition-[stroke-dashoffset]"
        />
      )}
    </svg>
  );
});

export const Progress = memo(function Progress({
  label,
  value,
  max = 100,
  variant = 'bar',
}: ProgressProps) {
  const maximum = Number.isFinite(max) && max > 0 ? max : 100;
  const current =
    value != null && Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : null;
  const percent = current === null ? null : (current / maximum) * 100;
  const valueLabel = percent === null ? '进行中…' : `${Math.round(percent)}%`;
  const indicatorStyle = useMemo(
    () => (percent === null ? undefined : { width: `${percent}%` }),
    [percent],
  );

  if (variant === 'inline-ring' || variant === 'icon-ring') {
    const showLabel = variant === 'inline-ring';
    return (
      <Primitive.Root asChild aria-label={label} max={maximum} value={current}>
        <span
          className={cn(
            'inline-flex items-center',
            showLabel && 'gap-1.5 whitespace-nowrap text-label text-muted-foreground tabular-nums',
          )}
          data-slot="progress"
        >
          <ProgressRing percent={percent} compact />
          {showLabel && (
            <span aria-hidden="true">
              {label} {valueLabel}
            </span>
          )}
        </span>
      </Primitive.Root>
    );
  }

  if (variant === 'ring') {
    return (
      <div className="grid justify-items-center gap-2 text-label" data-slot="progress">
        <span>{label}</span>
        <Primitive.Root
          aria-label={label}
          max={maximum}
          value={current}
          className="relative size-20"
        >
          <ProgressRing percent={percent} />
          <span
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center text-caption tabular-nums text-muted-foreground"
          >
            {valueLabel}
          </span>
        </Primitive.Root>
      </div>
    );
  }

  return (
    <div className="grid gap-2" data-slot="progress">
      {variant !== 'bar-only' && (
        <div className="flex justify-between gap-2 text-label">
          <span>{label}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground" aria-hidden="true">
            {valueLabel}
          </span>
        </div>
      )}
      <Primitive.Root
        aria-label={label}
        max={maximum}
        value={current}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <Primitive.Indicator
          className="h-full rounded-full bg-accent motion-safe:transition-[width] data-[state=indeterminate]:w-1/3 motion-safe:data-[state=indeterminate]:animate-[baton-indeterminate_1.5s_ease-in-out_infinite]"
          style={indicatorStyle}
        />
      </Primitive.Root>
    </div>
  );
});
