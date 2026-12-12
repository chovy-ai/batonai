import { memo, type ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { conversationColumnInset } from '../shared/conversation-column';

export interface ConversationLayoutProps {
  transcript: ReactNode;
  composer?: ReactNode;
  floating?: ReactNode;
}

/** Places a scrollable transcript, optional composer, and optional reserved right rail in a height-constrained panel. */
export const ConversationLayout = memo(function ConversationLayout({
  transcript,
  composer,
  floating,
}: ConversationLayoutProps) {
  return (
    <div
      data-slot="agent-conversation"
      data-docked={composer != null || undefined}
      className="baton-conversation baton-conversation-workspace @container/conversation-layout group/conversation relative flex size-full min-h-0 min-w-0"
    >
      <div
        data-slot="conversation-main-column"
        className="@container grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_auto]"
      >
        {transcript}
        {composer != null && (
          <div data-slot="conversation-composer-dock" className="relative min-w-0 bg-background">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-background via-background/75 to-transparent"
            />
            <div className={cn('min-w-0 pt-1 pb-3 @xl:pb-5', conversationColumnInset)}>
              {composer}
            </div>
          </div>
        )}
      </div>
      {floating != null && (
        <div
          data-slot="conversation-floating-panel"
          className="hidden h-full w-70 shrink-0 overflow-y-auto px-3 pt-5 pb-3 @[1100px]/conversation-layout:block"
        >
          {floating}
        </div>
      )}
    </div>
  );
});
