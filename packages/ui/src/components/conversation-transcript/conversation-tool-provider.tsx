import { memo } from 'react';
import { cn } from '../../lib/cn';

/** Provider identity beside a tool call; failure changes only its semantic color. */
export const ConversationToolProvider = memo(function ConversationToolProvider({
  name,
  failed = false,
  kind = 'provider',
}: {
  readonly name: string;
  readonly failed?: boolean;
  readonly kind?: 'provider' | 'background';
}) {
  return (
    <span
      data-slot="conversation-tool-provider"
      className={cn(
        'mr-px inline-flex h-5.25 w-[calc-size(max-content,round(nearest,size,1px))] shrink-0 -translate-y-[0.1px] items-center whitespace-nowrap rounded-(--baton-radius-stream-chip) px-1.75 font-mono text-stream-timestamp font-normal',
        (failed || kind === 'background') && 'text-stream-chip',
        failed
          ? 'bg-destructive-muted text-destructive'
          : kind === 'background'
            ? 'bg-accent-surface text-accent-subtle'
            : 'bg-mcp text-mcp-foreground',
      )}
    >
      <span className={cn((failed || kind === 'background') && 'translate-y-[0.7px]')}>{name}</span>
    </span>
  );
});
