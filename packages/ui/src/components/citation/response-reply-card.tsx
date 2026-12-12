import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import type { AssistantCitation, ResponseContextRecord } from './assistant-citation-types';

export interface ResponseReplyCardProps {
  readonly record: ResponseContextRecord;
  readonly leading?: boolean;
  readonly trailing?: boolean;
  readonly onJumpToSource?: (citation: AssistantCitation) => void;
}

export const ResponseReplyCard = memo(function ResponseReplyCard({
  record,
  leading = false,
  trailing = false,
  onJumpToSource,
}: ResponseReplyCardProps) {
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onJumpToSource?.(record.citation);
  });

  const subagentTitle = record.subagents?.map((item) => item.title).join(', ');
  const preview = record.citation.text.replace(/\s+/g, ' ').trim().slice(0, 300);

  return (
    <span
      data-slot="response-reply-card"
      className={cn('block', !leading && 'mt-2', !trailing && 'mb-2')}
    >
      <button
        type="button"
        data-citation-card="true"
        data-thread-find-ignore="true"
        aria-label={`Go to the response this replies to: ${record.label}`}
        onClick={handleClick}
        className="block w-full min-w-0 cursor-pointer rounded-lg bg-scrim/10 px-2.5 py-1.5 text-start text-sm text-muted-foreground transition-colors hover:bg-scrim/15 focus-visible:outline-2 focus-visible:outline-ring dark:bg-scrim/35 dark:hover:bg-scrim/50"
      >
        {subagentTitle ? (
          <span className="block truncate text-xs font-medium text-foreground/80">
            {subagentTitle}
          </span>
        ) : null}
        <span className="line-clamp-2 break-words">{preview}</span>
      </button>
    </span>
  );
});
