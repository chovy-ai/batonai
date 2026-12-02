import { type KeyboardEvent, type MouseEvent, useRef, useState } from 'react';
import { isInteractiveVisible } from '../components/search-input/search-shortcut';
import { useConversationListNavigation } from './use-conversation-list-navigation';
import { usePersistCallback } from './use-persist-callback';

const rowSelector = 'button[data-slot="conversation-list-open"]';
const searchSelector = '[data-slot="conversation-sidebar-search"] input';
const focusableSelector = 'button, input, a[href], [tabindex]';

function visibleRows(root: HTMLElement) {
  // A portalled menu can hide the whole app from assistive technology while rows remain in scope.
  return Array.from(root.querySelectorAll<HTMLButtonElement>(rowSelector)).filter((row) =>
    isInteractiveVisible(row, { ignoreModalBackground: true }),
  );
}

function selectionKey(event: KeyboardEvent<HTMLElement>) {
  const row = event.target;
  if (
    event.defaultPrevented ||
    event.nativeEvent.isComposing ||
    event.altKey ||
    !(row instanceof HTMLButtonElement) ||
    !event.currentTarget.contains(row) ||
    !row.matches(rowSelector)
  ) {
    return undefined;
  }
  return row.dataset.conversationKey ? row : undefined;
}

export function useConversationListSelection(onSearchChange: (query: string) => void) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const anchor = useRef<string | undefined>(undefined);
  const navigate = useConversationListNavigation(onSearchChange);

  const clear = usePersistCallback(() => {
    anchor.current = undefined;
    setSelected((current) => (current.size ? new Set() : current));
  });

  const toggle = usePersistCallback((key: string) => {
    anchor.current = key;
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });
  });

  const selectRange = usePersistCallback(
    (from: HTMLButtonElement, to: HTMLButtonElement, rows: HTMLButtonElement[]) => {
      const end = to.dataset.conversationKey;
      if (!end) {
        return;
      }
      const start =
        rows.find((row) => row.dataset.conversationKey === anchor.current) ??
        (from.dataset.conversationKey ? from : to);
      anchor.current = start.dataset.conversationKey;
      const indices = [rows.indexOf(start), rows.indexOf(to)];
      const keys = rows
        .slice(Math.min(...indices), Math.max(...indices) + 1)
        .flatMap((row) => row.dataset.conversationKey ?? []);
      setSelected(new Set(keys));
    },
  );

  const onClickCapture = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const row =
      event.target instanceof Element ? event.target.closest<HTMLButtonElement>(rowSelector) : null;
    if (!row || !event.currentTarget.contains(row)) {
      return;
    }
    if (
      event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      row.dataset.conversationKey
    ) {
      event.preventDefault();
      event.stopPropagation();
      const rows = visibleRows(event.currentTarget);
      selectRange(
        rows.find((candidate) => candidate.hasAttribute('aria-current')) ?? row,
        row,
        rows,
      );
      row.focus();
      return;
    }
    clear();
    anchor.current = row.dataset.conversationKey;
  });

  const onKeyDown = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    const row = selectionKey(event);
    const key = row?.dataset.conversationKey;
    const modified = event.metaKey || event.ctrlKey;
    if (!row || !key) {
      navigate(event);
      return;
    }
    if (modified && !event.shiftKey && event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) {
        toggle(key);
      }
      return;
    }
    const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (modified || !event.shiftKey || !direction) {
      navigate(event);
      return;
    }
    const rows = visibleRows(event.currentTarget).filter(
      (candidate) => candidate.dataset.conversationKey,
    );
    const next = rows[rows.indexOf(row) + direction];
    if (next) {
      event.preventDefault();
      selectRange(row, next, rows);
      next.focus();
    }
  });

  const ref = usePersistCallback((root: HTMLElement | null) => {
    if (!root) {
      return;
    }
    let focused: { key: string; index: number } | undefined;
    const onFocus = (event: FocusEvent) => {
      focused = undefined;
      if (event.target instanceof HTMLButtonElement && root.contains(event.target)) {
        const index = visibleRows(root).indexOf(event.target);
        if (index >= 0) {
          focused = { key: event.target.dataset.conversationKey ?? '', index };
        }
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        !(event.target instanceof Element) ||
        !root.contains(event.target.closest(focusableSelector))
      ) {
        focused = undefined;
      }
    };
    const observer = new MutationObserver(() => {
      const rows = visibleRows(root);
      const keys = new Set(rows.map((row) => row.dataset.conversationKey));
      setSelected((current) => {
        const visible = [...current].filter((key) => keys.has(key));
        return visible.length === current.size ? current : new Set(visible);
      });
      const active = document.activeElement;
      if (
        !focused ||
        (active !== document.body &&
          !(
            active instanceof HTMLElement &&
            root.contains(active) &&
            !isInteractiveVisible(active)
          ))
      ) {
        return;
      }
      const match = focused.key && rows.find((row) => row.dataset.conversationKey === focused?.key);
      const fallback =
        rows[Math.min(focused.index, rows.length - 1)] ??
        root.querySelector<HTMLInputElement>(searchSelector);
      (match || fallback)?.focus({ preventScroll: true });
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden', 'inert', 'aria-hidden', 'data-conversation-key'],
    });
    document.addEventListener('focusin', onFocus);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      observer.disconnect();
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  });

  return { selected, clear, ref, onClickCapture, onKeyDown };
}
