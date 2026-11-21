import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { conversationColumnInset } from '../shared/conversation-column';

export interface ConversationLayoutProps {
  transcript: ReactNode;
  composer?: ReactNode;
}

/** Places a scrollable transcript and an optional composer in a height-constrained panel. */
export const ConversationLayout = memo(function ConversationLayout({
  transcript,
  composer,
}: ConversationLayoutProps) {
  return (
    <div
      data-slot="agent-conversation"
      data-docked={composer != null || undefined}
      className="@container group/conversation grid size-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] gap-3"
    >
      {transcript}
      {composer != null && (
        <div className={cn('min-w-0 @xl:pb-4', conversationColumnInset)}>{composer}</div>
      )}
    </div>
  );
});
