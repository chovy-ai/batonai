import { memo } from 'react';
import { ConversationSearchResultRow } from './conversation-search-result-row';
import type { SidebarSearchResultItem } from './conversation-sidebar-shell-types';

export interface ConversationSearchListboxProps {
  readonly listboxId: string;
  readonly query: string;
  readonly results: readonly SidebarSearchResultItem[];
  readonly highlightedIndex: number;
  readonly emptyLabel: string;
  readonly untitledLabel: string;
  readonly archivedLabel?: string;
  readonly onSelect: (id: string) => void;
  readonly onHover: (id: string) => void;
}

export const ConversationSearchListbox = memo(function ConversationSearchListbox({
  listboxId,
  query,
  results,
  highlightedIndex,
  emptyLabel,
  untitledLabel,
  archivedLabel,
  onSelect,
  onHover,
}: ConversationSearchListboxProps) {
  if (results.length === 0) {
    return (
      <p role="status" className="px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
        {emptyLabel}
      </p>
    );
  }

  return (
    <div id={listboxId} role="listbox" className="flex flex-col gap-0.5">
      {results.map((item, index) => (
        <ConversationSearchResultRow
          key={item.id}
          id={item.id}
          optionId={`${listboxId}-${item.id}`}
          title={item.title}
          query={query}
          untitledLabel={untitledLabel}
          projectTitle={item.projectTitle}
          projectIconDataUrl={item.projectIconDataUrl}
          matchLabel={item.matchLabel}
          matchSnippet={item.matchSnippet}
          timestamp={item.timestamp}
          archived={item.archived}
          archivedLabel={archivedLabel}
          highlighted={index === highlightedIndex}
          active={Boolean(item.active)}
          onSelect={onSelect}
          onHover={onHover}
        />
      ))}
    </div>
  );
});
