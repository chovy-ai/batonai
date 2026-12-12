import { type ComponentProps, memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface KanbanCardMetaProps extends Omit<ComponentProps<'div'>, 'children'> {
  children: ReactNode;
}

export const KanbanCardMeta = memo(function KanbanCardMeta({
  className,
  children,
  ...props
}: KanbanCardMetaProps) {
  return (
    <div
      {...props}
      data-slot="kanban-card-meta"
      className={cn(
        'flex flex-wrap items-center gap-1.5 text-caption text-muted-foreground',
        className,
      )}
    >
      {children}
    </div>
  );
});
