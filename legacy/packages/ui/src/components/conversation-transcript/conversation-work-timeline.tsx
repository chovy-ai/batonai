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
        'baton-conversation grid min-w-0',
        density === 'compact' ? 'gap-0.5' : 'gap-1',
        density === 'task' && 'baton-task-transcript',
        className,
      )}
    >
      {children}
    </div>
  );
});
