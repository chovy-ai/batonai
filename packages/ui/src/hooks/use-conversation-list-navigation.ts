import type { KeyboardEvent } from 'react';
import { isInteractiveVisible } from '../components/search-input/search-shortcut';
import { usePersistCallback } from './use-persist-callback';

const rowSelector = 'button[data-slot="conversation-list-open"]';
const searchSelector = '[data-slot="conversation-sidebar-search"] input';

function moveFocus(event: KeyboardEvent<HTMLElement>, target: Element, direction: number) {
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(rowSelector)].filter(
    isInteractiveVisible,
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
    if (fromRow && event.key === '/') {
      const search = event.currentTarget.querySelector<HTMLInputElement>(searchSelector);
      if (search) {
        search.focus();
        search.select();
        event.preventDefault();
      }
      return;
    }
    if (!fromSearch && !fromRow) {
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
