import { memo, type ReactNode } from 'react';
import { Square } from '../../icons';
import { Button } from '../button/button';
import { Tooltip } from '../tooltip/tooltip';

export interface IssueAgentHeaderChipProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly stopLabel?: string;
  readonly onStop?: () => void;
  readonly busy?: boolean;
  readonly compact?: boolean;
}

/** One stationary header chip; stopping never changes the label's allocated width. */
export const IssueAgentHeaderChip = memo(function IssueAgentHeaderChip({
  icon,
  label,
  stopLabel,
  onStop,
  busy,
  compact = false,
}: IssueAgentHeaderChipProps) {
  const content = (
    <span className="group/working">
      <Button
        size={compact ? 'peek-chip' : 'header-chip'}
        variant="working"
        disabled={busy}
        onClick={onStop}
        aria-label={onStop && stopLabel ? `${label} · ${stopLabel}` : label}
      >
        <span
          className={`relative flex shrink-0 items-center justify-center ${compact ? 'size-3' : 'size-3.25'}`}
        >
          <span
            className={
              onStop
                ? 'group-hover/working:opacity-0 group-focus-visible/working:opacity-0'
                : undefined
            }
          >
            {icon}
          </span>
          {onStop && (
            <Square
              size={12}
              aria-hidden="true"
              className="absolute opacity-0 group-hover/working:opacity-100 group-focus-visible/working:opacity-100"
            />
          )}
        </span>
        <span className={compact ? undefined : '-translate-y-px'}>{label}</span>
      </Button>
    </span>
  );
  return stopLabel ? <Tooltip content={stopLabel}>{content}</Tooltip> : content;
});
