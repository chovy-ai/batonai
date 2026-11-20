import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { type RunStatusValue, runStatusConfig } from './run-status-config';

interface RunStatusIconProps {
  status: RunStatusValue;
  /** Hide the icon from assistive technology when a visible label sits next to it. */
  decorative?: boolean;
}

/** Icon-only agent run status for dense places such as tabs; announces the status label. */
export const RunStatusIcon = memo(function RunStatusIcon({
  status,
  decorative = false,
}: RunStatusIconProps) {
  const { label, color, icon: Icon } = runStatusConfig[status];
  return (
    <span
      data-slot="run-status-icon"
      data-status={status}
      role="img"
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      className={cn('inline-flex shrink-0 items-center justify-center', color)}
    >
      {Icon ? <Icon size={12} aria-hidden="true" /> : <Spinner size="sm" />}
    </span>
  );
});
