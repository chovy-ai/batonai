import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface TableCellProps extends WithoutStyleOverrides<ComponentProps<'td'>> {
  priority?: 'primary' | 'secondary';
}

export const TableCell = memo(function TableCell({ priority, ...props }: TableCellProps) {
  return (
    <td
      {...props}
      data-priority={priority}
      className="px-3 py-1 text-start align-middle @max-[30rem]:data-[priority=secondary]:hidden"
    />
  );
});
