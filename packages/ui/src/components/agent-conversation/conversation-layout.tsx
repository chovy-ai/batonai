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
      className="baton-conversation @container group/conversation relative flex size-full min-h-0 min-w-0"
    >
      <div
        className={cn(
          '@container grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)_auto]',
          floating != null &&
            '@4xl:[&_.baton-conversation-column]:ml-6 @4xl:[&_.baton-conversation-column]:mr-auto',
        )}
      >
        {transcript}
        {composer != null && (
          <div className="relative min-w-0 bg-background">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-6 h-6 bg-linear-to-t from-background via-background/75 to-transparent"
            />
            <div className={cn('min-w-0 pt-1 pb-2 @xl:pb-3.5', conversationColumnInset)}>
              {composer}
            </div>
          </div>
        )}
      </div>
      {floating != null && (
        <div
          data-slot="conversation-floating-panel"
          className="absolute start-[808px] top-11 hidden w-62 @4xl:block"
        >
          {floating}
        </div>
      )}
    </div>
  );
});
