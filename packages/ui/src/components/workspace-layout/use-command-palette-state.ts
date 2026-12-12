import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { filterCommandGroups } from './command-palette-matcher';
import type { CommandPaletteGroup, CommandPaletteItem } from './command-palette-types';

export interface SubmenuView {
  readonly id: string;
  readonly title: string;
  readonly placeholder?: string;
  readonly groups: readonly CommandPaletteGroup[];
}

const EMPTY_GROUPS: readonly CommandPaletteGroup[] = [];

function getNextPaletteItemId(
  items: readonly CommandPaletteItem[],
  activeId: string | undefined,
  delta: 1 | -1,
): string | undefined {
  if (items.length === 0) {
    return undefined;
  }
  const currentIndex = items.findIndex((item) => item.id === activeId);
  const nextIndex = currentIndex < 0 ? 0 : (currentIndex + delta + items.length) % items.length;
  return items[nextIndex]?.id;
}

function tryPopViewOnKey(
  event: KeyboardEvent<HTMLInputElement>,
  query: string,
  hasSubmenu: boolean,
  onPopView: () => void,
): boolean {
  if (!hasSubmenu) {
    return false;
  }
  if (event.key === 'Backspace' && !query) {
    event.preventDefault();
    onPopView();
    return true;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    onPopView();
    return true;
  }
  return false;
}

export function useCommandPaletteState(options: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly groups: readonly CommandPaletteGroup[];
  readonly searchGroups?: readonly CommandPaletteGroup[];
  readonly initialQuery: string;
  readonly initialSubmenuId?: string;
}) {
  const { open, onOpenChange, groups, searchGroups, initialQuery, initialSubmenuId } = options;
  const [query, setQuery] = useState(initialQuery);
  const [viewStack, setViewStack] = useState<readonly SubmenuView[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (open && !wasOpen) {
      const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
      if (activeEl instanceof HTMLElement) {
        previousFocusRef.current = activeEl;
      }
      setQuery(initialQuery);
      const sub = initialSubmenuId
        ? groupsRef.current
            .flatMap((group) => group.items)
            .find((item) => item.id === initialSubmenuId && item.submenuGroups)
        : undefined;
      setViewStack(
        sub?.submenuGroups
          ? [
              {
                id: sub.id,
                title: sub.submenuTitle ?? sub.title,
                placeholder: sub.submenuPlaceholder,
                groups: sub.submenuGroups,
              },
            ]
          : [],
      );
      queueMicrotask(() => inputRef.current?.focus());
    } else if (!open && wasOpen && previousFocusRef.current) {
      const target = previousFocusRef.current;
      previousFocusRef.current = null;
      queueMicrotask(() => {
        if (target.isConnected) {
          target.focus();
        }
      });
    }
  }, [initialQuery, initialSubmenuId, open]);

  const currentView = viewStack.at(-1);
  const isRoot = !currentView;
  const activeSourceGroups = useMemo(() => {
    if (currentView) {
      return currentView.groups;
    }
    return query.trim().length > 0 && searchGroups ? searchGroups : groups;
  }, [currentView, groups, query, searchGroups]);

  const filtered = useMemo(
    () => filterCommandGroups(activeSourceGroups, query, isRoot),
    [activeSourceGroups, isRoot, query],
  );

  const effectiveActiveId = useMemo(() => {
    if (activeId && filtered.flatItems.some((item) => item.id === activeId)) {
      return activeId;
    }
    return filtered.flatItems[0]?.id;
  }, [activeId, filtered.flatItems]);

  const handlePopView = usePersistCallback(() => {
    setViewStack((prev) => prev.slice(0, -1));
    setQuery('');
    queueMicrotask(() => inputRef.current?.focus());
  });

  const handleActivateItem = usePersistCallback((item: CommandPaletteItem) => {
    if (item.kind === 'submenu' && item.submenuGroups) {
      setViewStack((prev) => [
        ...prev,
        {
          id: item.id,
          title: item.submenuTitle ?? item.title,
          placeholder: item.submenuPlaceholder,
          groups: item.submenuGroups ?? EMPTY_GROUPS,
        },
      ]);
      setQuery('');
      setActiveId(undefined);
      queueMicrotask(() => inputRef.current?.focus());
      return;
    }
    onOpenChange(false);
    item.onSelect?.();
  });

  const handleInputChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });

  const handleClear = usePersistCallback(() => {
    setQuery('');
    inputRef.current?.focus();
  });

  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process') {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const nextId = getNextPaletteItemId(
        filtered.flatItems,
        effectiveActiveId,
        event.key === 'ArrowDown' ? 1 : -1,
      );
      if (nextId !== undefined) {
        setActiveId(nextId);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const target = filtered.flatItems.find((item) => item.id === effectiveActiveId);
      if (target) {
        handleActivateItem(target);
      }
      return;
    }
    tryPopViewOnKey(event, query, viewStack.length > 0, handlePopView);
  });

  return {
    query,
    viewStack,
    currentView,
    filtered,
    effectiveActiveId,
    inputRef,
    setActiveId,
    handlePopView,
    handleActivateItem,
    handleInputChange,
    handleClear,
    handleKeyDown,
  };
}
