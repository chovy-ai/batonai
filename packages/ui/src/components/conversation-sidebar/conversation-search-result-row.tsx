import { memo, useEffect, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { ConversationProjectIcon } from './conversation-project-icon';
import { HighlightedText } from './conversation-sidebar-highlight';

export interface ConversationSearchResultRowProps {
  readonly id: string;
  readonly optionId: string;
  readonly title: string;
  readonly query: string;
  readonly untitledLabel: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly matchLabel?: string;
  readonly matchSnippet?: string;
  readonly timestamp?: string;
  readonly archived?: boolean;
  readonly archivedLabel?: string;
  readonly highlighted: boolean;
  readonly active: boolean;
  readonly onSelect: (id: string) => void;
  readonly onHover?: (id: string) => void;
}

export const ConversationSearchResultRow = memo(function ConversationSearchResultRow({
  id,
  optionId,
  title,
  query,
  untitledLabel,
  projectTitle,
  projectIconDataUrl,
  matchLabel,
  matchSnippet,
  timestamp,
  archived = false,
  archivedLabel,
  highlighted,
  active,
  onSelect,
  onHover,
}: ConversationSearchResultRowProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (highlighted && typeof buttonRef.current?.scrollIntoView === 'function') {
      buttonRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [highlighted]);

  const handleSelect = usePersistCallback(() => {
    onSelect(id);
  });

  const handleMouseEnter = usePersistCallback(() => {
    onHover?.(id);
  });

  const displayTitle = title.trim() || untitledLabel;

  return (
    <button
      ref={buttonRef}
      id={optionId}
      type="button"
      role="option"
      aria-selected={highlighted}
      data-slot="conversation-search-result-row"
      data-highlighted={highlighted || undefined}
      data-archived={archived || undefined}
      onClick={handleSelect}
      onMouseEnter={handleMouseEnter}
      className={cn(
        'flex w-full cursor-pointer flex-col gap-0.5 rounded-lg px-(--baton-sidebar-row-content-inset) py-1.5 text-left transition-colors outline-none',
        active
          ? 'bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70'
          : highlighted
            ? 'bg-sidebar-row-hover text-sidebar-foreground'
            : archived
              ? 'text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground'
              : 'text-sidebar-foreground/85 hover:bg-sidebar-row-hover hover:text-sidebar-foreground',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <ConversationProjectIcon
          title={projectTitle}
          iconDataUrl={projectIconDataUrl}
          className={cn('size-3.5 shrink-0', archived && 'grayscale')}
        />
        <HighlightedText
          text={displayTitle}
          query={query}
          className="min-w-0 flex-1 truncate text-[13px] leading-snug"
        />
        {archived && archivedLabel ? (
          <span className="shrink-0 rounded-xs bg-muted px-1 py-0.5 text-2xs text-sidebar-muted-foreground">
            {archivedLabel}
          </span>
        ) : null}
        {timestamp ? (
          <span className="shrink-0 text-2xs tabular-nums text-sidebar-muted-foreground">
            {timestamp}
          </span>
        ) : null}
      </div>
      {matchSnippet ? (
        <div className="flex min-w-0 items-center gap-1 pl-5.5 text-xs text-sidebar-muted-foreground">
          {matchLabel ? <span className="shrink-0 font-medium">{matchLabel}</span> : null}
          <HighlightedText text={matchSnippet} query={query} className="min-w-0 flex-1 truncate" />
        </div>
      ) : projectTitle ? (
        <div className="truncate pl-5.5 text-xs text-sidebar-muted-foreground">{projectTitle}</div>
      ) : null}
    </button>
  );
});
