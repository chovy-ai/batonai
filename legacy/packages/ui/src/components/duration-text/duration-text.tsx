import { memo } from 'react';
import { EMPTY_VALUE, formatDuration, formatExactDuration } from '../../format';
import { Tooltip } from '../tooltip/tooltip';

export interface DurationTextProps {
  ms: number | null | undefined;
  showExactOnHover?: boolean;
}

export const DurationText = memo(function DurationText({
  ms,
  showExactOnHover = true,
}: DurationTextProps) {
  const formatted = formatDuration(ms);
  if (formatted === EMPTY_VALUE) {
    return (
      <span data-slot="duration-text" className="text-muted-foreground">
        {EMPTY_VALUE}
      </span>
    );
  }

  const exact = formatExactDuration(ms);
  const content = (
    <span data-slot="duration-text" className="tabular-nums whitespace-nowrap">
      {formatted}
    </span>
  );

  if (showExactOnHover && exact !== formatted) {
    return <Tooltip content={exact}>{content}</Tooltip>;
  }

  return content;
});
