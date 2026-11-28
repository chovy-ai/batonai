import { memo } from 'react';
import { cn } from '../../lib/cn';
import type { KanbanEdge } from './kanban-types';

export interface KanbanDropIndicatorProps {
  edge?: KanbanEdge;
  visible?: boolean;
  className?: string;
}

const edgePositionClasses: Record<KanbanEdge, string> = {
  top: 'inset-x-0 -top-1.5 h-0.5',
  bottom: 'inset-x-0 -bottom-1.5 h-0.5',
  left: 'inset-y-1 -left-2 w-0.5',
  right: 'inset-y-1 -right-2 w-0.5',
};

const terminalPositionClasses: Record<KanbanEdge, string> = {
  top: '-left-1 -top-[3px]',
  bottom: '-left-1 -top-[3px]',
  left: '-left-[3px] -top-1',
  right: '-left-[3px] -top-1',
};

export const KanbanDropIndicator = memo(function KanbanDropIndicator({
  edge = 'top',
  visible = true,
  className,
}: KanbanDropIndicatorProps) {
  if (!visible) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-slot="kanban-drop-indicator"
      data-edge={edge}
      className={cn(
        'pointer-events-none absolute z-20 rounded-full bg-ring motion-safe:animate-[baton-fade-in_var(--baton-duration-tree)_var(--baton-ease-panel)]',
        edgePositionClasses[edge],
        className,
      )}
    >
      <span
        className={cn(
          'absolute size-2 rounded-full ring-shadow-accent bg-card',
          terminalPositionClasses[edge],
        )}
      />
    </div>
  );
});
