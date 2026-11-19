import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface TableRowActionsProps {
  children: ReactNode;
  /** Keeps the controls visible even when the row is not hovered or focused. */
  visible?: boolean;
  /** Horizontal alignment inside the cell: 'end' for trailing menus, 'start' for leading checkboxes. */
  align?: 'start' | 'end';
}

export const TableRowActions = memo(function TableRowActions({
  children,
  visible = false,
  align = 'end',
}: TableRowActionsProps) {
  return (
    <div
      data-slot="table-row-actions"
      data-visible={visible || undefined}
      className={cn(
        align === 'end' ? 'flex items-center justify-end gap-1' : 'inline-flex items-center gap-1',
        'motion-safe:transition-opacity',
        !visible &&
          'pointer-fine:opacity-0 pointer-fine:[[data-slot=table-row]:hover_&]:opacity-100 pointer-fine:[[data-slot=table-row]:focus-within_&]:opacity-100 pointer-fine:has-[[data-state=open]]:opacity-100 pointer-fine:has-[[aria-expanded=true]]:opacity-100',
      )}
    >
      {children}
    </div>
  );
});
