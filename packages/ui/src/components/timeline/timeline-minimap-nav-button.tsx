import { memo } from 'react';
import { ChevronDown, ChevronUp } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

export interface TimelineMinimapNavButtonProps {
  readonly direction: 'previous' | 'next';
  readonly label: string;
  readonly disabled: boolean;
  readonly interactive: boolean;
  readonly onClick: () => void;
}

export const TimelineMinimapNavButton = memo(function TimelineMinimapNavButton({
  direction,
  label,
  disabled,
  interactive,
  onClick,
}: TimelineMinimapNavButtonProps) {
  const isPrev = direction === 'previous';
  const Icon = isPrev ? ChevronUp : ChevronDown;

  return (
    <span
      className={cn(
        'absolute left-1 z-10 inline-flex -translate-x-1/2 opacity-0 transition-opacity duration-150 group-hover/minimap:opacity-100 focus-within:opacity-100',
        interactive ? 'pointer-events-auto' : 'pointer-events-none',
        isPrev ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
      )}
    >
      <SharedTooltipTrigger label={label} side={isPrev ? 'top' : 'bottom'}>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-micro"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          <Icon className="size-3.5 text-foreground/90" aria-hidden />
        </Button>
      </SharedTooltipTrigger>
    </span>
  );
});
