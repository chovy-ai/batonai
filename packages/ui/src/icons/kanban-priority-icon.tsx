import { type ComponentProps, memo } from 'react';
import { cn } from '../lib/cn';

export type KanbanPriority = 'none' | 'urgent' | 'high' | 'medium' | 'normal' | 'low';

interface KanbanPriorityIconProps extends ComponentProps<'svg'> {
  priority?: KanbanPriority;
  size?: number | string;
}

const color = {
  none: 'text-muted-foreground',
  urgent: 'text-kanban-priority-urgent',
  high: 'text-kanban-priority-high',
  medium: 'text-subtle-foreground',
  normal: 'text-subtle-foreground',
  low: 'text-subtle-foreground',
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
      viewBox="0 0 12 12"
      fill="currentColor"
      className={cn('shrink-0', color[priority], className)}
    >
      {priority === 'urgent' ? (
        <>
          <rect width="12" height="12" rx="3" />
          <path
            d="M6 3v3.5"
            stroke="var(--baton-kanban-priority-urgent-mark)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="6" cy="9" r=".65" fill="var(--baton-kanban-priority-urgent-mark)" />
        </>
      ) : (
        <>
          <rect x="0" y="8" width="2.4" height="4" rx="1" opacity={priority === 'none' ? 0.3 : 1} />
          <rect
            x="4"
            y="5"
            width="2.4"
            height="7"
            rx="1"
            opacity={priority === 'low' || priority === 'none' ? 0.3 : 1}
          />
          <rect
            x="8"
            y="2"
            width="2.4"
            height="10"
            rx="1"
            opacity={priority === 'high' ? 1 : 0.3}
          />
        </>
      )}
    </svg>
  );
});
