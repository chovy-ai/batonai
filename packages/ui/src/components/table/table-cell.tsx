import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface TableCellProps extends WithoutStyleOverrides<ComponentProps<'td'>> {
  priority?: 'primary' | 'secondary';
  singleLine?: boolean;
  width?: 'grow';
}

export const TableCell = memo(function TableCell({
  priority,
  singleLine,
  width,
  ...props
}: TableCellProps) {
  return (
    <td
      {...props}
      data-priority={priority}
      className={cn(
        'px-3 py-1 text-start align-middle @max-[30rem]:data-[priority=secondary]:hidden',
        singleLine && 'whitespace-nowrap',
        width === 'grow' && 'max-w-0',
      )}
    />
  );
});
