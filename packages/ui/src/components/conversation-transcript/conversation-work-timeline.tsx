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
      className={cn('ms-2 grid min-w-0 gap-0.5 border-s border-divider ps-2', className)}
    >
      {children}
    </div>
  );
});
