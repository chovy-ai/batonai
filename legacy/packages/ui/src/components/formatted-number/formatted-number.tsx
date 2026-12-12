import { memo } from 'react';
import { EMPTY_VALUE, formatCompactNumber, formatNumber, formatPercent } from '../../format';
import { Tooltip } from '../tooltip/tooltip';

const formatters = {
  default: formatNumber,
  compact: formatCompactNumber,
  percent: formatPercent,
} as const;

export interface FormattedNumberProps {
  value: number | null | undefined;
  format?: keyof typeof formatters;
}

export const FormattedNumber = memo(function FormattedNumber({
  value,
  format = 'default',
}: FormattedNumberProps) {
  if (value == null || !Number.isFinite(value)) {
    return (
      <span data-slot="formatted-number" className="text-muted-foreground">
        {EMPTY_VALUE}
      </span>
    );
  }

  const formatted = formatters[format](value);
  const node = (
    <span data-slot="formatted-number" className="tabular-nums whitespace-nowrap">
      {formatted}
    </span>
  );

  const exact = formatNumber(value);
  if (format === 'compact' && formatted !== exact) {
    return <Tooltip content={exact}>{node}</Tooltip>;
  }

  return node;
});
