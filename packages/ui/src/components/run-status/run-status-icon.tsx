import { memo } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { type RunState, runStatusConfig } from './run-status-config';

interface RunStatusIconProps {
  state: RunState;
  /** Hide the icon from assistive technology when a visible label sits next to it. */
  decorative?: boolean;
}

/** Icon-only agent run status for dense places such as tabs; announces the state label. */
export const RunStatusIcon = memo(function RunStatusIcon({
  state,
  decorative = false,
}: RunStatusIconProps) {
  const { label, color, icon: Icon } = runStatusConfig[state];
  return (
    <span
      data-slot="run-status-icon"
      data-state={state}
      role="img"
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      className={cn('inline-flex shrink-0 items-center justify-center', color)}
    >
      {Icon ? <Icon size={12} aria-hidden="true" /> : <Spinner size="sm" />}
    </span>
  );
});
