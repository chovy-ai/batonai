import type { KeyboardEvent } from 'react';
import { isInteractiveVisible } from '../components/search-input/search-shortcut';
import { usePersistCallback } from './use-persist-callback';

const rowSelector = 'button[data-slot="conversation-list-open"]';
const searchSelector = '[data-slot="conversation-sidebar-search"] input';

function moveFocus(event: KeyboardEvent<HTMLElement>, target: Element, direction: number) {
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(rowSelector)].filter(
    (row) => isInteractiveVisible(row),
  );
  const index =
    target instanceof HTMLInputElement
      ? direction > 0
        ? -1
        : rows.length
      : rows.indexOf(target as HTMLButtonElement);
  const destination = rows[index + direction];
  if (destination) {
    event.preventDefault();
    destination.focus();
  }
}

function handleRowKey(event: KeyboardEvent<HTMLElement>) {
  if (event.key === '/') {
    const search = event.currentTarget.querySelector<HTMLInputElement>(searchSelector);
    search?.focus();
    search?.select();
    event.preventDefault();
    return true;
  }
  if (event.key === 'Home' || event.key === 'End') {
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(rowSelector)].filter(
      (row) => isInteractiveVisible(row),
    );
    event.preventDefault();
    rows.at(event.key === 'Home' ? 0 : -1)?.focus();
    return true;
  }
  return false;
}

export function useConversationListNavigation(onSearchChange: (query: string) => void) {
  return usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }
    const fromSearch = target.matches(searchSelector);
    if (
      fromSearch &&
      target instanceof HTMLInputElement &&
      target.value &&
      event.key === 'Escape'
    ) {
      event.preventDefault();
      event.stopPropagation();
      onSearchChange('');
      return;
    }
    const fromRow = target.matches(rowSelector);
    if ((!fromSearch && !fromRow) || (fromRow && handleRowKey(event))) {
      return;
    }
    const direction = { ArrowDown: 1, ArrowUp: -1, ...(fromRow && { j: 1, k: -1 }) }[
      event.key as 'ArrowDown' | 'ArrowUp' | 'j' | 'k'
    ];
    if (direction) {
      moveFocus(event, target, direction);
    }
  });
}
