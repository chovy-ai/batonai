import {
  type ChangeEvent,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Search, X } from '../../icons';
import { Button } from '../button/button';
import { Kbd } from '../kbd/kbd';
import { ScrollArea } from '../scroll-area/scroll-area';
import { SettingsNavGroups } from './settings-nav-groups';

export interface SettingsNavItem {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly keywords?: readonly string[];
}

export interface SettingsNavGroup {
  readonly id: string;
  readonly label: string;
  readonly headingHidden?: boolean;
  readonly items: readonly SettingsNavItem[];
}

export interface SettingsNavProps {
  readonly groups: readonly SettingsNavGroup[];
  readonly activeId: string;
  readonly searchQuery: string;
  readonly searchPlaceholder: string;
  readonly clearSearchLabel: string;
  readonly emptySearchLabel: string;
  readonly navLabel: string;
  readonly onSelect: (id: string) => void;
  readonly onSearchQueryChange: (query: string) => void;
  readonly footer?: ReactNode;
}

function filterNavGroups(
  groups: readonly SettingsNavGroup[],
  searchQuery: string,
): readonly SettingsNavGroup[] {
  const needle = searchQuery.trim().toLowerCase();
  if (!needle) {
    return groups;
  }
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          item.label.toLowerCase().includes(needle) ||
          Boolean(item.keywords?.some((kw) => kw.toLowerCase().includes(needle))),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export const SettingsNav = memo(function SettingsNav({
  groups,
  activeId,
  searchQuery,
  searchPlaceholder,
  clearSearchLabel,
  emptySearchLabel,
  navLabel,
  onSelect,
  onSearchQueryChange,
  footer,
}: SettingsNavProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (
        !inInput &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key === '/'
      ) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredGroups = useMemo(() => filterNavGroups(groups, searchQuery), [groups, searchQuery]);

  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) =>
    onSearchQueryChange(event.target.value),
  );
  const handleClear = usePersistCallback(() => {
    onSearchQueryChange('');
    inputRef.current?.focus();
  });
  const handleInputKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && searchQuery.length > 0) {
      event.stopPropagation();
      onSearchQueryChange('');
    } else if (event.key === 'Enter' && filteredGroups[0]?.items[0]) {
      onSelect(filteredGroups[0].items[0].id);
    }
  });

  return (
    <nav
      aria-label={navLabel}
      data-slot="settings-nav"
      className="flex w-60 shrink-0 flex-col border-e border-sidebar-border bg-sidebar text-sidebar-foreground max-md:w-14"
    >
      <div className="p-2.5 max-md:hidden">
        <div className="flex h-8 items-center gap-2 rounded-md border border-transparent bg-sidebar-control-surface/70 px-2 text-sm text-sidebar-muted-foreground focus-within:border-ring/60 focus-within:text-sidebar-foreground">
          <Search className="size-3.5 shrink-0" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            value={searchQuery}
            onChange={handleInputChange}
            onKeyDown={handleInputKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-xs text-sidebar-foreground outline-none placeholder:text-sidebar-muted-foreground"
          />
          {searchQuery.length > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={clearSearchLabel}
              onClick={handleClear}
            >
              <X className="size-3" />
            </Button>
          ) : (
            <Kbd>/</Kbd>
          )}
        </div>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <SettingsNavGroups
          groups={filteredGroups}
          activeId={activeId}
          emptyLabel={emptySearchLabel}
          onSelect={onSelect}
        />
      </ScrollArea>
      {footer ? (
        <div className="border-t border-sidebar-border p-2.5 max-md:hidden">{footer}</div>
      ) : null}
    </nav>
  );
});
