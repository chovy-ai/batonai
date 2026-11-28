import { Progress as Primitive } from 'radix-ui';
import { memo, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';

type ProgressTone = 'accent' | 'primary' | 'neutral' | 'warning' | 'danger';

interface ProgressProps {
  label: string;
  value?: number | null;
  max?: number;
  variant?: 'bar' | 'bar-only' | 'ring' | 'inline-ring' | 'icon-ring';
  tone?: ProgressTone;
  track?: 'muted' | 'card' | 'meter';
  barSize?: 'thin' | 'compact' | 'default';
}

const ringStrokeByTone: Record<ProgressTone, string> = {
  accent: 'stroke-accent',
  primary: 'stroke-primary',
  neutral:
    'stroke-quota-normal in-[button:hover]:stroke-foreground in-[button[aria-expanded=true]]:stroke-foreground',
  warning: 'stroke-quota-warn',
  danger: 'stroke-quota-critical',
};

const barFillByTone: Record<ProgressTone, string> = {
  accent: 'bg-accent',
  primary: 'bg-primary',
  neutral: 'bg-quota-normal',
  warning: 'bg-quota-warn',
  danger: 'bg-quota-critical',
};

const trackFill = {
  card: 'bg-card',
  meter: 'bg-(--baton-progress-track)',
  muted: 'bg-muted',
} as const;

const ProgressRing = memo(function ProgressRing({
  percent,
  size,
  tone = 'accent',
}: {
  percent: number | null;
  size: 'full' | 'inline' | 'icon';
  tone?: ProgressTone;
}) {
  const icon = size === 'icon';
  const compact = size !== 'full';
  const radius = icon ? (7.9 * 80) / 18 : 35;
  const strokeWidth = icon ? (2.2 * 80) / 18 : compact ? 10 : 6;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 80"
      className={cn(
        icon ? 'size-4 shrink-0' : compact ? 'size-3.5 shrink-0' : 'size-full',
        percent === null && 'motion-safe:animate-spin',
      )}
      fill="none"
      strokeWidth={strokeWidth}
    >
      <circle
        cx="40"
        cy="40"
        r={radius}
        className={icon ? 'stroke-quota-track' : compact ? 'stroke-border' : 'stroke-muted'}
      />
      {percent !== 0 && (
        <circle
          cx="40"
          cy="40"
          r={radius}
          pathLength="100"
          transform="rotate(-90 40 40)"
          strokeLinecap="round"
          strokeDasharray={percent === null ? '25 75' : 100}
          strokeDashoffset={percent === null ? undefined : 100 - percent}
          data-tone={tone}
          className={cn(
            ringStrokeByTone[tone],
            'motion-safe:transition-[stroke-dashoffset,stroke]',
          )}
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
  tone = 'accent',
  track = 'muted',
  barSize = variant === 'bar-only' ? 'thin' : 'default',
}: ProgressProps) {
  const t = useTranslator(uiMessages);
  const maximum = Number.isFinite(max) && max > 0 ? max : 100;
  const current =
    value != null && Number.isFinite(value) ? Math.min(maximum, Math.max(0, value)) : null;
  const percent = current === null ? null : (current / maximum) * 100;
  const valueLabel = percent === null ? t('inProgress') : `${Math.round(percent)}%`;
  const indicatorStyle = useMemo(
    () =>
      percent === null
        ? undefined
        : { width: variant === 'bar-only' ? `round(nearest, ${percent}%, 1px)` : `${percent}%` },
    [percent, variant],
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
          <ProgressRing percent={percent} size={showLabel ? 'inline' : 'icon'} tone={tone} />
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
          <ProgressRing percent={percent} size="full" tone={tone} />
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
        className={cn(
          'rounded-full overflow-hidden',
          trackFill[track],
          barSize === 'thin' ? 'h-1.25' : barSize === 'compact' ? 'h-1.5' : 'h-2',
        )}
      >
        <Primitive.Indicator
          data-tone={tone}
          className={cn(
            'h-full rounded-full motion-safe:transition-[width,background-color] data-[state=indeterminate]:w-1/3 motion-safe:data-[state=indeterminate]:animate-[baton-indeterminate_1.5s_ease-in-out_infinite]',
            barFillByTone[tone],
          )}
          style={indicatorStyle}
        />
      </Primitive.Root>
    </div>
  );
});
