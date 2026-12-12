import { memo, type ReactNode, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';

export type DetailsUsageTone = 'error' | 'warning' | null;

export interface DetailsUsageRowProps {
  readonly label: string;
  readonly fill: number | null;
  readonly tone: DetailsUsageTone;
  readonly value: string;
  readonly ariaValue?: string;
  readonly muted?: boolean;
  readonly tooltip: ReactNode;
  readonly onClick?: () => void;
}

const ROW_BASE_CLASS =
  'col-span-3 grid h-6 grid-cols-subgrid items-center rounded-lg px-2.5 outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-popup-open:bg-foreground/5 dark:hover:bg-foreground/10 dark:data-popup-open:bg-foreground/10';
const TRACK_CLASS =
  'relative h-[3px] rounded-full bg-muted-foreground/30 dark:bg-muted-foreground/20';
const FILL_BASE_CLASS = 'absolute inset-y-0 left-0 rounded-full';

function resolveFillColorClass(tone: DetailsUsageTone, muted: boolean): string {
  if (tone === 'error') {
    return 'bg-error';
  }
  if (tone === 'warning') {
    return 'bg-warning';
  }
  return muted ? 'bg-muted-foreground' : 'bg-foreground/80';
}

function resolveValueColorClass(tone: DetailsUsageTone, hasFill: boolean): string {
  if (tone === 'error') {
    return 'text-error-foreground';
  }
  if (tone === 'warning') {
    return 'text-warning-foreground';
  }
  return hasFill ? 'text-foreground/80' : 'text-muted-foreground';
}

export const DetailsUsageRow = memo(function DetailsUsageRow({
  label,
  fill,
  tone,
  value,
  ariaValue = value,
  muted = false,
  tooltip,
  onClick,
}: DetailsUsageRowProps) {
  const fillStyle = useMemo(
    () => (fill !== null && fill > 0 ? { width: `max(${fill}%, 6px)` } : undefined),
    [fill],
  );
  const fillClassName = cn(FILL_BASE_CLASS, resolveFillColorClass(tone, muted));
  const valueClassName = cn(
    'text-end font-medium tabular-nums',
    fill === null && 'col-span-2',
    resolveValueColorClass(tone, fill !== null),
  );

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={onClick}
            className={cn(ROW_BASE_CLASS, onClick ? 'group cursor-pointer' : 'cursor-default')}
          />
        }
      >
        <span className="max-w-28 truncate text-left text-muted-foreground group-hover:text-foreground">
          {label}
        </span>
        {fill !== null ? (
          <span className={TRACK_CLASS}>
            {fill > 0 ? <span className={fillClassName} style={fillStyle} /> : null}
          </span>
        ) : null}
        <span className={valueClassName}>{value}</span>
        {ariaValue && ariaValue !== value ? (
          <span className="sr-only">{` (${ariaValue})`}</span>
        ) : null}
      </TooltipTrigger>
      <TooltipPopup side="left" sideOffset={16}>
        <div className="flex flex-col gap-0.5">{tooltip}</div>
      </TooltipPopup>
    </Tooltip>
  );
});
