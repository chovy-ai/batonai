import { type ComponentProps, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { useKanbanColumnContext } from './kanban-context';

export interface KanbanColumnFooterProps extends Omit<ComponentProps<'footer'>, 'children'> {
  children: ReactNode;
}

export const KanbanColumnFooter = memo(function KanbanColumnFooter({
  className,
  children,
  ...props
}: KanbanColumnFooterProps) {
  const column = useKanbanColumnContext();

  if (column?.collapsed) {
    return null;
  }

  return (
    <footer
      {...props}
      data-slot="kanban-column-footer"
      className={cn('sticky bottom-0 shrink-0 pt-1.5', className)}
    >
      {children}
    </footer>
  );
});
