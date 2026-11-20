import { memo } from 'react';
import { cn } from '../../lib/cn';
import { type RunStatusValue, runStatusConfig } from './run-status-config';
import { RunStatusIcon } from './run-status-icon';

export type { RunStatusValue };

interface RunStatusProps {
  status: RunStatusValue;
}

/** Shared status label, color, and icon for agent runs across lists, details, and logs. */
export const RunStatus = memo(function RunStatus({ status }: RunStatusProps) {
  const { label, color } = runStatusConfig[status];
  return (
    <span
      data-slot="run-status"
      data-status={status}
      className={cn('inline-flex items-center gap-1.5 text-label whitespace-nowrap', color)}
    >
      <RunStatusIcon status={status} decorative />
      {label}
    </span>
  );
});
