import {
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type RefObject,
  useMemo,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { History, Search, SquarePen, X } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuItemLabel } from '../menu/menu-item-label';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { SidebarMenuButton } from '../sidebar/sidebar-menu-button';
import { ConversationProjectFilter } from './conversation-project-filter';
import type { SidebarProjectOption } from './conversation-project-filter-item';
import type { ConversationSidebarShellLabels } from './conversation-sidebar-shell-types';

export interface ConversationSidebarHeaderProps {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly searchQuery: string;
  readonly resultsVisible: boolean;
  readonly listboxId: string;
  readonly activeDescendant?: string;
  readonly recentSearchQueries?: readonly string[];
  readonly projects: readonly SidebarProjectOption[];
  readonly selectedProjectIds: readonly string[];
  readonly defaultProjectFilterOpen?: boolean;
  readonly newConversationDisabled?: boolean;
  readonly newConversationShortcutLabel?: string;
  readonly newConversationHint?: string;
  readonly labels: ConversationSidebarShellLabels;
  readonly onSearchInput: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onSearchKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly onSelectRecentSearch: (query: string) => void;
  readonly onClearSearchHistory?: () => void;
  readonly onClearSearch: () => void;
  readonly onSelectProject: (projectId: string, multi: boolean) => void;
  readonly onSelectAllProjects: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onAddProject: () => void;
  readonly onNewConversation: () => void;
}

export const ConversationSidebarHeader = memo(function ConversationSidebarHeader({
  inputRef,
  searchQuery,
  resultsVisible,
  listboxId,
  activeDescendant,
  recentSearchQueries,
  projects,
  selectedProjectIds,
  defaultProjectFilterOpen = false,
  newConversationDisabled = false,
  newConversationShortcutLabel,
  newConversationHint,
  labels,
  onSearchInput,
  onSearchKeyDown,
  onSelectRecentSearch,
  onClearSearchHistory,
  onClearSearch,
  onSelectProject,
  onSelectAllProjects,
  onTogglePinProject,
  onAddProject,
  onNewConversation,
}: ConversationSidebarHeaderProps) {
  const historyTriggerButton = useMemo(
    () => (
      <Button
        size="icon-micro"
        variant="ghost-muted"
        aria-label={labels.recentSearches ?? labels.searchPlaceholder}
        className="shrink-0"
      >
        <History className="size-3" />
      </Button>
    ),
    [labels.recentSearches, labels.searchPlaceholder],
  );

  const handleClearHistory = usePersistCallback(() => {
    onClearSearch();
    onClearSearchHistory?.();
  });

  const handleSelectRecentSearchClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const query = event.currentTarget.dataset.query;
    if (query) {
      onSelectRecentSearch(query);
    }
  });

  const newConversationHeadline = newConversationShortcutLabel
    ? `${labels.newConversation} (${newConversationShortcutLabel})`
    : labels.newConversation;
  const newConversationTooltip = newConversationHint ? (
    <span className="flex flex-col gap-0.5">
      <span>{newConversationHeadline}</span>
      <span className="text-muted-foreground">{newConversationHint}</span>
    </span>
  ) : (
    newConversationHeadline
  );

  const hasHistory = Boolean(recentSearchQueries && recentSearchQueries.length > 0);

  return (
    <div data-slot="conversation-sidebar-header" className="isolate flex items-center gap-1">
      <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-within:bg-sidebar-row-hover focus-within:text-sidebar-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring/70">
        <Search className="size-4 shrink-0 text-(--baton-sidebar-icon-color)" aria-hidden />
        <Input
          ref={inputRef}
          unstyled
          nativeInput
          type="search"
          role="combobox"
          aria-expanded={resultsVisible}
          aria-controls={resultsVisible ? listboxId : undefined}
          aria-activedescendant={activeDescendant}
          aria-autocomplete="list"
          value={searchQuery}
          onChange={onSearchInput}
          onKeyDown={onSearchKeyDown}
          placeholder={labels.searchPlaceholder}
          aria-label={labels.searchPlaceholder}
          className="min-w-0 flex-1 [&_[data-slot=input]]:h-auto [&_[data-slot=input]]:p-0 [&_[data-slot=input]]:font-medium [&_[data-slot=input]]:text-sidebar-foreground [&_[data-slot=input]]:text-sm [&_[data-slot=input]]:leading-normal [&_[data-slot=input]]:placeholder:text-sidebar-muted-foreground"
        />
        {hasHistory && recentSearchQueries ? (
          <Menu>
            <MenuTrigger render={historyTriggerButton} />
            <MenuPopup align="end" finalFocus={inputRef}>
              {recentSearchQueries.map((query) => (
                <MenuItem key={query} data-query={query} onClick={handleSelectRecentSearchClick}>
                  <MenuItemLabel>{query}</MenuItemLabel>
                </MenuItem>
              ))}
              {onClearSearchHistory ? (
                <>
                  <MenuSeparator />
                  <MenuItem onClick={handleClearHistory}>
                    <MenuItemLabel>{labels.clearSearchHistory ?? labels.clearSearch}</MenuItemLabel>
                  </MenuItem>
                </>
              ) : null}
            </MenuPopup>
          </Menu>
        ) : null}
        {searchQuery ? (
          <Button
            variant="ghost-muted"
            size="icon-micro"
            aria-label={labels.clearSearch}
            onClick={onClearSearch}
            className="shrink-0"
          >
            <X className="size-3" />
          </Button>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center">
        {projects.length > 0 ? (
          <ConversationProjectFilter
            projects={projects}
            selectedProjectIds={selectedProjectIds}
            labels={labels}
            defaultOpen={defaultProjectFilterOpen}
            onSelectProject={onSelectProject}
            onSelectAll={onSelectAllProjects}
            onTogglePinProject={onTogglePinProject}
            onAddProject={onAddProject}
          />
        ) : null}
        <SharedTooltipTrigger label={newConversationTooltip} side="bottom">
          <SidebarMenuButton
            size="icon"
            aria-label={labels.newConversation}
            disabled={newConversationDisabled}
            onClick={onNewConversation}
            className="relative size-7 shrink-0"
          >
            <SquarePen className="size-4" />
          </SidebarMenuButton>
        </SharedTooltipTrigger>
      </div>
    </div>
  );
});
