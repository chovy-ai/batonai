import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface ConversationWorkTimelineProps {
  readonly children: ReactNode;
  readonly className?: string;
}

export const ConversationWorkTimeline = memo(function ConversationWorkTimeline({
  children,
  className,
}: ConversationWorkTimelineProps) {
  return (
    <div
      data-slot="conversation-work-timeline"
      className={cn(
        'relative ms-2 grid min-w-0 before:absolute before:inset-y-0 before:start-0 before:w-px before:ring-shadow-divider',
        className,
      )}
    >
      {children}
    </div>
  );
});
