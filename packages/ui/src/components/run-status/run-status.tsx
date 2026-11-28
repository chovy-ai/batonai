import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { type RunStatusValue, runStatusConfig } from './run-status-config';
import { RunStatusIcon } from './run-status-icon';

export type { RunStatusValue };

interface RunStatusProps {
  status: RunStatusValue;
  /** Replaces the shared label where a surface words the status for its own context. */
  label?: string;
  /** Omits the leading status icon when an adjacent avatar already displays the status dot. */
  hideIcon?: boolean;
}

/** Shared status label, color, and icon for agent runs across lists, details, and logs. */
export const RunStatus = memo(function RunStatus({
  status,
  label,
  hideIcon = false,
}: RunStatusProps) {
  const t = useTranslator(uiMessages);
  const config = runStatusConfig[status];
  return (
    <span
      data-slot="run-status"
      data-status={status}
      className={cn(
        'inline-flex items-center gap-1.5 text-caption font-medium whitespace-nowrap',
        config.color,
      )}
    >
      {!hideIcon && <RunStatusIcon status={status} decorative />}
      <span data-slot="run-status-label">{label ?? t(config.labelKey)}</span>
    </span>
  );
});
