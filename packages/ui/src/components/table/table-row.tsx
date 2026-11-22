import { type ComponentProps, memo } from 'react';
import type { WithoutStyleOverrides } from '../../lib/component-props';

interface TableRowProps extends WithoutStyleOverrides<ComponentProps<'tr'>> {
  selected?: boolean;
}

export const TableRow = memo(function TableRow({ selected, ...props }: TableRowProps) {
  return (
    <tr
      {...props}
      data-slot="table-row"
      data-selected={selected || undefined}
      className="h-(--baton-row-height) border-b border-border group-data-sticky-table:border-b-0 group-data-sticky-table:[&>td]:border-b group-data-sticky-table:[&>td]:border-border hover:bg-muted data-selected:bg-selection data-selected:hover:bg-selection-hover"
    />
  );
});
