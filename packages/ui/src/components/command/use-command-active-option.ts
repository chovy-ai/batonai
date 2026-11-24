import { useEffect, useRef } from 'react';

export function useCommandActiveOption() {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const input = inputRef.current;
    const list = listRef.current;
    if (!input || !list) {
      return;
    }

    // cmdk can mark an option selected before its ID reaches the combobox.
    const syncActiveOption = () => {
      const activeId = list.querySelector('[role="option"][aria-selected="true"]')?.id ?? null;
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
    observer.observe(list, { subtree: true, childList: true, attributeFilter: ['aria-selected'] });
    syncActiveOption();
    return () => observer.disconnect();
  }, []);

  return { inputRef, listRef };
}
