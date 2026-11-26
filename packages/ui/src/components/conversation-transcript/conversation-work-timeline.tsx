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
      className={cn('grid min-w-0 gap-1 border-s border-divider ps-3', className)}
    >
      {children}
    </div>
  );
});
