import { useEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';

export function useCommandActiveOption() {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [listElement, setListElement] = useState<HTMLDivElement | null>(null);

  const setListRef = usePersistCallback((node: HTMLDivElement | null) => {
    listRef.current = node;
    setListElement(node);
  });

  useEffect(() => {
    const input = inputRef.current;
    if (!input || !listElement) {
      return;
    }

    // cmdk can mark an option selected before its ID reaches the combobox.
    const syncActiveOption = () => {
      const activeId =
        listElement.querySelector('[role="option"][aria-selected="true"]')?.id ?? null;
      if (input.getAttribute('aria-activedescendant') === activeId) {
        return;
      }
      if (activeId === null) {
        input.removeAttribute('aria-activedescendant');
      } else {
        input.setAttribute('aria-activedescendant', activeId);
      }
    };

    const observer = new MutationObserver(syncActiveOption);
    observer.observe(listElement, {
      subtree: true,
      childList: true,
      attributeFilter: ['aria-selected'],
    });
    syncActiveOption();
    return () => observer.disconnect();
  }, [listElement]);

  return { inputRef, listRef, setListRef };
}
