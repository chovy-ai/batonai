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
      viewBox="0 0 14 14"
      fill="currentColor"
      className={cn('shrink-0', color[priority], className)}
    >
      {priority === 'urgent' ? (
        <>
          <rect width="14" height="14" rx="3.5" />
          {/* Vector outline of the design's 11px bold urgency mark; independent of font loading. */}
          <path
            d="M6.24939 8.44604 6.10706 3.24683H7.82581L7.68347 8.44604ZM6.96912 11.15576Q6.51526 11.15576 6.25342 10.91541Q5.99158 10.67505 5.99158 10.25879Q5.99158 9.83716 6.25342 9.5968Q6.51526 9.35645 6.96912 9.35645Q7.42297 9.35645 7.68347 9.5968Q7.94397 9.83716 7.94397 10.25879Q7.94397 10.67505 7.68347 10.91541Q7.42297 11.15576 6.96912 11.15576Z"
            fill="var(--baton-kanban-priority-urgent-mark)"
          />
        </>
      ) : (
        <>
          <rect
            x="1"
            y="8"
            width="2.8"
            height="5"
            rx="1"
            className={priority === 'none' ? 'fill-muted-foreground opacity-30' : undefined}
          />
          <rect
            x="5.6"
            y="4.5"
            width="2.8"
            height="8.5"
            rx="1"
            className={
              priority === 'low' || priority === 'none'
                ? 'fill-muted-foreground opacity-30'
                : undefined
            }
          />
          <rect
            x="10.2"
            y="1"
            width="2.8"
            height="12"
            rx="1"
            className={priority === 'high' ? undefined : 'fill-muted-foreground opacity-30'}
          />
        </>
      )}
    </svg>
  );
});
