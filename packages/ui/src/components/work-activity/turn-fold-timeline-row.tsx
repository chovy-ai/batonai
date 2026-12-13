import { memo } from 'react';
import { ChevronDown, ChevronRight } from '../../icons';
import { cn } from '../../lib/cn';
import { formatDayAwareTime, formatFullTimestamp } from '../message/message-time';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface TurnFoldTimelineRowProps {
  readonly label: string;
  readonly expanded: boolean;
  readonly createdAt?: string;
  readonly loading?: boolean;
  readonly error?: string;
  readonly onToggle: () => void;
  readonly className?: string;
}

export const TurnFoldTimelineRow = memo(function TurnFoldTimelineRow({
  label,
  expanded,
  createdAt,
  loading = false,
  error,
  onToggle,
  className,
}: TurnFoldTimelineRowProps) {
  const shortTime = formatDayAwareTime(createdAt);

  return (
    <div
      data-slot="turn-fold-timeline-row"
      className={cn('group/timeline-row border-b border-border/60 pt-1 pe-0.5 pb-2', className)}
    >
      <div className="relative flex items-center gap-1">
        <button
          type="button"
          aria-expanded={expanded}
          aria-busy={loading}
          onClick={onToggle}
          className="flex cursor-pointer select-none items-center gap-1 rounded-md px-1 text-sm leading-relaxed tabular-nums text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
        >
          <span>
            {label}
            {error ? ` · ${error}` : ''}
          </span>
          {expanded ? (
            <ChevronDown className="size-3.5" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5" aria-hidden />
          )}
        </button>
        {shortTime ? (
          <SharedTooltipTrigger label={formatFullTimestamp(createdAt) ?? shortTime} side="top">
            <span className="ms-auto shrink-0 text-xs tabular-nums text-muted-foreground opacity-0 transition-opacity pointer-coarse:opacity-100 group-hover/timeline-row:opacity-100">
              {shortTime}
            </span>
          </SharedTooltipTrigger>
        ) : null}
      </div>
    </div>
  );
});
