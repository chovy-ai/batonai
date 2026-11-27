import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ConversationWorkTimelineProps {
  readonly children: ReactNode;
  readonly density?: 'default' | 'compact' | 'task';
  readonly className?: string;
}

export const ConversationWorkTimeline = memo(function ConversationWorkTimeline({
  children,
  density = 'default',
  className,
}: ConversationWorkTimelineProps) {
  return (
    <div
      data-slot="conversation-work-timeline"
      className={cn(
        'baton-conversation relative ms-1.75 grid min-w-0 before:absolute before:inset-y-1 before:start-0 before:w-px before:bg-rail',
        density === 'compact' ? 'gap-px' : 'gap-1',
        density === 'task' && 'baton-task-transcript',
        className,
      )}
    >
      {children}
    </div>
  );
});
