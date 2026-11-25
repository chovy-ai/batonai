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
      className="@container group/conversation relative grid size-full min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto]"
    >
      {transcript}
      {composer != null && (
        <div className="relative min-w-0 bg-background">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-background via-background/75 to-transparent"
          />
          <div className={cn('min-w-0 pt-1 pb-2 @xl:pb-4', conversationColumnInset)}>
            {composer}
          </div>
        </div>
      )}
    </div>
  );
});
