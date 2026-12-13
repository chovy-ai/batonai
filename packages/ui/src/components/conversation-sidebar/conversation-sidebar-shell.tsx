import { type ChangeEvent, type KeyboardEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ConversationDeleteDialog } from './conversation-delete-dialog';
import { ConversationDraftBlock } from './conversation-draft-block';
import { ConversationSearchListbox } from './conversation-search-listbox';
import { ConversationSidebarHeader } from './conversation-sidebar-header';
import type { ConversationSidebarShellProps } from './conversation-sidebar-shell-types';
import { SidebarFolderDrop } from './sidebar-folder-drop';

export type * from './conversation-sidebar-shell-types';

const SEARCH_LISTBOX_ID = 'conversation-sidebar-search-listbox';

function renderShellContent(
  props: ConversationSidebarShellProps,
  searchActive: boolean,
  clampedIndex: number,
  onSelectSearchRow: (id: string) => void,
  onHoverSearchRow: (id: string) => void,
) {
  if (searchActive && props.searchResults) {
    return (
      <ConversationSearchListbox
        listboxId={SEARCH_LISTBOX_ID}
        query={props.searchQuery}
        results={props.searchResults}
        highlightedIndex={clampedIndex}
        emptyLabel={props.labels.searchEmptyLabel ?? ''}
        untitledLabel={props.labels.searchUntitledLabel ?? ''}
        archivedLabel={props.labels.searchArchivedLabel}
        onSelect={onSelectSearchRow}
        onHover={onHoverSearchRow}
      />
    );
  }
  const { drafts, onSelectDraft, onDiscardDraft, labels } = props;
  return (
    <>
      {drafts && drafts.length > 0 && onSelectDraft && onDiscardDraft ? (
        <ConversationDraftBlock
          drafts={drafts}
          emptyPreviewLabel={labels.draftEmptyLabel ?? labels.newConversation}
          discardLabel={labels.draftDiscardLabel ?? labels.clearSearch}
          showJumpHints={props.showJumpHints ?? false}
          onSelectDraft={onSelectDraft}
          onDiscardDraft={onDiscardDraft}
        />
      ) : null}
      {props.children}
    </>
  );
}

export const ConversationSidebarShell = memo(function ConversationSidebarShell(
  props: ConversationSidebarShellProps,
) {
  const { searchQuery, searchResults, labels, onSearchChange, onSelectSearchResult } = props;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [highlight, setHighlight] = useState({ query: searchQuery, index: 0 });
  const searchActive = searchQuery.trim().length > 0 && searchResults !== undefined;
  const highlightedIndex = highlight.query === searchQuery ? highlight.index : 0;
  const resolvedProjectIds = useMemo<readonly string[]>(
    () => props.selectedProjectIds ?? (props.selectedProjectId ? [props.selectedProjectId] : []),
    [props.selectedProjectId, props.selectedProjectIds],
  );
  const resultCount = searchResults?.length ?? 0;
  const resultsVisible = searchActive && resultCount > 0;
  const clampedIndex = resultCount > 0 ? Math.min(highlightedIndex, resultCount - 1) : 0;
  const activeOption = resultsVisible ? searchResults[clampedIndex] : undefined;
  const activeDescendant = activeOption ? `${SEARCH_LISTBOX_ID}-${activeOption.id}` : undefined;

  const handleSearchInput = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onSearchChange(event.target.value),
  );
  const handleSelectRecentSearch = usePersistCallback((query: string) => {
    onSearchChange(query);
    inputRef.current?.focus();
  });
  const handleClearSearch = usePersistCallback(() => {
    onSearchChange('');
    inputRef.current?.focus();
  });
  const handleSearchKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process' || event.keyCode === 229) {
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && resultsVisible) {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setHighlight((prev) => ({
        query: searchQuery,
        index: ((prev.query === searchQuery ? prev.index : 0) + delta + resultCount) % resultCount,
      }));
    } else if (event.key === 'Enter' && activeOption) {
      event.preventDefault();
      onSelectSearchResult?.(activeOption.id);
    } else if (event.key === 'Escape' && searchQuery) {
      event.preventDefault();
      onSearchChange('');
    }
  });
  const handleSelectProject = usePersistCallback((id: string, multi: boolean) =>
    props.onSelectProjectFilter(id, multi),
  );
  const handleSelectAll = usePersistCallback(() => props.onSelectProjectFilter(undefined, false));
  const handleSelectSearchRow = usePersistCallback((id: string) => onSelectSearchResult?.(id));
  const handleHoverSearchRow = usePersistCallback((id: string) => {
    const idx = searchResults?.findIndex((item) => item.id === id) ?? -1;
    if (idx >= 0) {
      setHighlight({ query: searchQuery, index: idx });
    }
  });

  const shellBody = (
    <div
      data-slot="conversation-sidebar-shell"
      className="flex min-h-0 flex-1 flex-col gap-1.5 pb-1"
    >
      <ConversationSidebarHeader
        inputRef={inputRef}
        searchQuery={searchQuery}
        resultsVisible={resultsVisible}
        listboxId={SEARCH_LISTBOX_ID}
        activeDescendant={activeDescendant}
        recentSearchQueries={props.recentSearchQueries}
        projects={props.projects}
        selectedProjectIds={resolvedProjectIds}
        defaultProjectFilterOpen={props.defaultProjectFilterOpen}
        newConversationDisabled={props.newConversationDisabled}
        newConversationShortcutLabel={props.newConversationShortcutLabel}
        newConversationHint={props.newConversationHint}
        labels={labels}
        onSearchInput={handleSearchInput}
        onSearchKeyDown={handleSearchKeyDown}
        onSelectRecentSearch={handleSelectRecentSearch}
        onClearSearchHistory={props.onClearSearchHistory}
        onClearSearch={handleClearSearch}
        onSelectProject={handleSelectProject}
        onSelectAllProjects={handleSelectAll}
        onTogglePinProject={props.onTogglePinProject}
        onAddProject={props.onAddProject}
        onNewConversation={props.onNewConversation}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
        {renderShellContent(
          props,
          searchActive,
          clampedIndex,
          handleSelectSearchRow,
          handleHoverSearchRow,
        )}
      </div>
      {props.footer ? <div className="shrink-0 pt-1">{props.footer}</div> : null}
      {props.deleteDialog ? <ConversationDeleteDialog {...props.deleteDialog} /> : null}
    </div>
  );

  if (!props.onDropFolderFiles && !props.forceFolderDropOverlay) {
    return shellBody;
  }
  return (
    <SidebarFolderDrop
      dropLabel={labels.dropFolderLabel ?? labels.addProject}
      forceActive={props.forceFolderDropOverlay ?? false}
      onDropFiles={props.onDropFolderFiles}
    >
      {shellBody}
    </SidebarFolderDrop>
  );
});
