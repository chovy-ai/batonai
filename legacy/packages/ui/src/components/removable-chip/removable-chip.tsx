import { memo, type ReactNode } from 'react';
import { X } from '../../icons';
import { cn } from '../../lib/cn';
import { Tooltip } from '../tooltip/tooltip';

export interface RemovableChipProps {
  label: string;
  icon?: ReactNode;
  suffix?: string;
  muted?: boolean;
  onOpen: () => void;
  onRemove?: () => void;
  removeLabel: string;
}
export const RemovableChip = memo(function RemovableChip({
  label,
  icon,
  suffix,
  muted,
  onOpen,
  onRemove,
  removeLabel,
}: RemovableChipProps) {
  return (
    <span
      className={cn(
        'inline-flex h-7.5 min-w-28 max-w-full items-center rounded-(--baton-radius-stream-control) ring-shadow',
        muted ? 'min-w-45 bg-card text-muted-foreground' : 'bg-group text-foreground',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1.5 pl-2.5 pr-0 text-label outline-none focus-visible:ring-shadow-control [&_svg]:size-3.5',
          muted ? 'font-normal' : 'font-medium',
        )}
      >
        <span className={muted ? 'text-faint-foreground' : 'text-accent'}>{icon}</span>
        <span className="truncate">
          {label}
          {suffix && ` · ${suffix}`}
        </span>
      </button>
      {onRemove ? (
        <Tooltip content={removeLabel}>
          <button
            type="button"
            aria-label={removeLabel}
            onClick={onRemove}
            className="flex h-full w-5.5 shrink-0 items-center justify-start rounded-md text-faint-foreground outline-none hover:text-foreground focus-visible:ring-shadow-control"
          >
            <X size={12} />
          </button>
        </Tooltip>
      ) : (
        <span className="w-2" />
      )}
    </span>
  );
});
