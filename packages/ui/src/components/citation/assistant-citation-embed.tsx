import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { type AssistantCitation, assistantCitationLabel } from './assistant-citation-types';

export interface AssistantCitationEmbedProps {
  readonly citation: AssistantCitation;
  readonly leading?: boolean;
  readonly trailing?: boolean;
  readonly onJumpToSource?: (citation: AssistantCitation) => void;
}

function flattenWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ');
}

export const AssistantCitationEmbed = memo(function AssistantCitationEmbed({
  citation,
  leading = false,
  trailing = false,
  onJumpToSource,
}: AssistantCitationEmbedProps) {
  const wholeResponse = citation.prefix === '' && citation.suffix === '';
  const label = assistantCitationLabel(citation);

  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onJumpToSource?.(citation);
  });

  return (
    <span
      data-slot="assistant-citation-embed"
      className={cn('block', !leading && 'mt-2', !trailing && 'mb-2')}
    >
      <button
        type="button"
        data-citation-card="true"
        data-thread-find-ignore="true"
        aria-label={`Go to quoted response: ${label}`}
        onClick={handleClick}
        className="block w-full min-w-0 cursor-pointer rounded-lg bg-scrim/10 px-2.5 py-1.5 text-start text-sm text-muted-foreground transition-colors hover:bg-scrim/15 focus-visible:outline-2 focus-visible:outline-ring dark:bg-scrim/35 dark:hover:bg-scrim/50"
      >
        <span className="line-clamp-2 break-words">
          {wholeResponse ? (
            flattenWhitespace(citation.text)
          ) : (
            <>
              {citation.prefix ? `…${flattenWhitespace(citation.prefix)}` : null}
              <mark className="rounded-sm bg-foreground/12 px-0.5 text-foreground">
                {flattenWhitespace(citation.text)}
              </mark>
              {citation.suffix ? `${flattenWhitespace(citation.suffix)}…` : null}
            </>
          )}
        </span>
      </button>
      {citation.comment ? (
        <span className="mt-1.5 block whitespace-pre-wrap text-sm text-message-foreground">
          {citation.comment}
        </span>
      ) : null}
    </span>
  );
});
