import { type ComponentProps, memo } from 'react';
import { cn } from '../../lib/cn';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface TableRowProps extends WithoutStyleOverrides<ComponentProps<'tr'>> {
  selected?: boolean;
  separator?: boolean;
}

export const TableRow = memo(function TableRow({
  selected,
  separator = true,
  ...props
}: TableRowProps) {
  return (
    <tr
      {...props}
      data-slot="table-row"
      data-selected={selected || undefined}
      className={cn(
        'h-(--baton-row-height) hover:bg-muted data-selected:bg-selection data-selected:hover:bg-selection-hover',
        separator &&
          'ring-shadow-divider-bottom group-data-sticky-table:shadow-none group-data-sticky-table:[&>td]:ring-shadow-divider-bottom',
      )}
    />
  );
});
