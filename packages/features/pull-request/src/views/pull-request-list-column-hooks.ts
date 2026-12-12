import { type RefObject, useEffect, useRef, useState } from 'react';

const FIND_BLOCKER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [aria-modal="true"], dialog[open]';

export function usePullRequestCondensedTopbar(input: {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly markerRef: RefObject<HTMLDivElement | null>;
  readonly inFlowSearchRef: RefObject<HTMLDivElement | null>;
  readonly topbarSearchRef: RefObject<HTMLDivElement | null>;
  readonly availability: string;
  readonly maximizedAway: boolean;
}) {
  const { scrollRef, markerRef, inFlowSearchRef, topbarSearchRef, availability, maximizedAway } =
    input;
  const topbarSearchFocusedRef = useRef(false);
  const [condensed, setCondensed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (availability !== 'ready') {
      setCondensed(false);
      return;
    }
    const marker = markerRef.current;
    if (!marker || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observerInstance = new IntersectionObserver(
      ([entry]) => setCondensed(entry ? !entry.isIntersecting : false),
      { root: scrollRef.current },
    );
    observerInstance.observe(marker);
    return () => observerInstance.disconnect();
  }, [availability, markerRef, scrollRef]);

  useEffect(() => {
    if (!condensed && searchOpen) {
      setSearchOpen(false);
    }
  }, [condensed, searchOpen]);

  useEffect(() => {
    if (condensed || !topbarSearchFocusedRef.current) {
      return;
    }
    topbarSearchFocusedRef.current = false;
    const inputEl = inFlowSearchRef.current?.querySelector('input');
    if (!inputEl) {
      return;
    }
    inputEl.focus();
    inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
  }, [condensed, inFlowSearchRef]);

  useEffect(() => {
    if (maximizedAway || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.shiftKey) {
        return;
      }
      if (event.key.toLowerCase() !== 'f' || !(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (event.target instanceof Element && event.target.closest(FIND_BLOCKER_SELECTOR)) {
        return;
      }
      event.preventDefault();
      if (condensed) {
        setSearchOpen(true);
      }
      const inputEl = (condensed ? topbarSearchRef : inFlowSearchRef).current?.querySelector(
        'input',
      );
      inputEl?.focus();
      inputEl?.select();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [condensed, inFlowSearchRef, maximizedAway, topbarSearchRef]);

  return {
    condensed,
    searchOpen,
    setSearchOpen,
    setTopbarSearchFocused: (focused: boolean) => {
      topbarSearchFocusedRef.current = focused;
    },
  };
}
