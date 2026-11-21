import { type ComponentProps, memo } from 'react';
import { cn } from '../lib/cn';

export type KanbanPriority = 'none' | 'urgent' | 'high' | 'medium' | 'normal' | 'low';

interface KanbanPriorityIconProps extends ComponentProps<'svg'> {
  priority?: KanbanPriority;
  size?: number | string;
}

const color = {
  none: 'text-muted-foreground',
  urgent: 'text-destructive',
  high: 'text-kanban-priority-high',
  medium: 'text-kanban-priority-normal',
  normal: 'text-kanban-priority-normal',
  low: 'text-muted-foreground',
};

export const KanbanPriorityIcon = memo(function KanbanPriorityIcon({
  priority = 'normal',
  size = 14,
  className,
  ...props
}: KanbanPriorityIconProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="currentColor"
      className={cn('shrink-0', color[priority], className)}
    >
      {priority === 'urgent' ? (
        <>
          <rect x="1" y="1" width="14" height="14" rx="3" />
          <path d="M8 4.5v4" stroke="var(--color-card)" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="11.5" r=".75" fill="var(--color-card)" />
        </>
      ) : priority === 'none' ? (
        <path
          d="M2.5 8h2m2.5 0h2m2.5 0h2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : (
        <>
          <rect x="2" y="8" width="3.5" height="6" rx="1" />
          <rect
            x="6.25"
            y="5"
            width="3.5"
            height="9"
            rx="1"
            opacity={priority === 'low' ? 0.35 : 1}
          />
          <rect
            x="10.5"
            y="2"
            width="3.5"
            height="12"
            rx="1"
            opacity={priority === 'high' ? 1 : 0.35}
          />
        </>
      )}
    </svg>
  );
});
