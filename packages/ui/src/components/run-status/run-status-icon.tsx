import { memo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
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
  const t = useTranslator(uiMessages);
  const { labelKey, color, icon: Icon } = runStatusConfig[status];
  return (
    <span
      data-slot="run-status-icon"
      data-status={status}
      role="img"
      aria-label={decorative ? undefined : t(labelKey)}
      aria-hidden={decorative || undefined}
      className={cn('inline-flex shrink-0 items-center justify-center', color)}
    >
      {Icon ? <Icon size={12} aria-hidden="true" /> : <Spinner size="sm" />}
    </span>
  );
});
