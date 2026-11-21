import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface KanbanCardHeaderProps {
  identifier?: string;
  leading?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export const KanbanCardHeader = memo(function KanbanCardHeader({
  identifier,
  leading,
  actions,
  className,
}: KanbanCardHeaderProps) {
  return (
    <div
      data-slot="kanban-card-header"
      className={cn('flex min-h-5 items-center justify-between gap-2', className)}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        {leading}
        {identifier && (
          <span className="truncate font-mono text-micro text-muted-foreground">{identifier}</span>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within/kanban-card:opacity-100 group-hover/kanban-card:opacity-100 has-[[data-state=open]]:opacity-100">
          {actions}
        </div>
      )}
    </div>
  );
});
