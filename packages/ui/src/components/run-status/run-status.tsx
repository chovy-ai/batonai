import { memo } from 'react';
import { cn } from '../../lib/cn';
import { type RunState, runStatusConfig } from './run-status-config';
import { RunStatusIcon } from './run-status-icon';

export type { RunState };

interface RunStatusProps {
  state: RunState;
}

/** Shared status label, color, and icon for agent runs across lists, details, and logs. */
export const RunStatus = memo(function RunStatus({ state }: RunStatusProps) {
  const { label, color } = runStatusConfig[state];
  return (
    <span
      data-slot="run-status"
      data-state={state}
      className={cn('inline-flex items-center gap-1.5 text-label whitespace-nowrap', color)}
    >
      <RunStatusIcon state={state} decorative />
      {label}
    </span>
  );
});
