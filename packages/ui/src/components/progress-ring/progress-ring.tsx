import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';

export interface ProgressRingProps {
  /** Number of completed units. */
  readonly completed: number;
  /** Total number of units. */
  readonly total: number;
  /** Diameter in pixels (default 14). */
  readonly size?: number;
  /** Stroke thickness in pixels (default 1.75). */
  readonly strokeWidth?: number;
  /** Whether to render a compact "completed/total" tabular label beside the ring. */
  readonly showText?: boolean;
  /** Compact task metadata uses the smaller count type scale. */
  readonly density?: 'default' | 'compact';
  /** Optional custom accessible label. */
  readonly label?: string;
  readonly className?: string;
}

export const ProgressRing = memo(function ProgressRing({
  completed,
  total,
  size = 14,
  strokeWidth = 1.75,
  showText = false,
  density = 'default',
  label,
  className,
}: ProgressRingProps) {
  const t = useTranslator(uiMessages);
  const safeTotal = Math.max(0, total);
  const safeCompleted = Math.min(Math.max(0, completed), safeTotal);
  const ratio = safeTotal > 0 ? safeCompleted / safeTotal : 0;
  const radius = (size - strokeWidth) / 2 - (density === 'compact' ? 0.65 : 0);
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const isComplete = safeTotal > 0 && safeCompleted === safeTotal;
  const ariaLabel =
    label ?? t('progressRingCompleted', { completed: safeCompleted, total: safeTotal });

  return (
    <span
      data-slot="progress-ring"
      data-complete={isComplete ? 'true' : undefined}
      role="img"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 text-caption text-muted-foreground tabular-nums',
        className,
      )}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
        className="-rotate-90 shrink-0"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className={density === 'compact' ? 'stroke-muted-foreground/28' : 'stroke-border'}
        />
        {ratio > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={
              isComplete
                ? 'stroke-success-foreground'
                : density === 'compact'
                  ? 'stroke-subtle-foreground'
                  : 'stroke-foreground'
            }
          />
        )}
      </svg>
      {showText && (
        <span
          className={cn(
            'font-mono',
            density === 'compact' ? 'text-task-timer font-medium' : 'text-micro',
            'leading-none',
          )}
        >
          {safeCompleted}/{safeTotal}
        </span>
      )}
    </span>
  );
});
