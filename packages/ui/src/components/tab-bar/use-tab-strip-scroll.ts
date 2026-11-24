import { type CSSProperties, type RefObject, useEffect, useState } from 'react';

const fadeSize = 24;

interface Overflow {
  readonly left: boolean;
  readonly right: boolean;
}

const noOverflow: Overflow = { left: false, right: false };

function readOverflow(scroller: HTMLElement): Overflow {
  const max = scroller.scrollWidth - scroller.clientWidth;
  return { left: scroller.scrollLeft > 1, right: scroller.scrollLeft < max - 1 };
}

/**
 * Scrolls only the strip (never ancestors, unlike `scrollIntoView`) so the active tab
 * sits clear of the edge fades. Without an id it reveals the tab marked active.
 */
function revealTab(scroller: HTMLElement, tabId: string | undefined) {
  const tab = [...scroller.querySelectorAll<HTMLElement>('[data-slot="tab-bar-item"]')].find(
    (item) =>
      tabId === undefined ? item.hasAttribute('data-active') : item.dataset.tabId === tabId,
  );
  if (!tab) {
    return;
  }
  const { left, right } = readOverflow(scroller);
  const bounds = scroller.getBoundingClientRect();
  const rect = tab.getBoundingClientRect();
  const visibleLeft = bounds.left + (left ? fadeSize : 0);
  const visibleRight = bounds.right - (right ? fadeSize : 0);
  if (rect.left < visibleLeft) {
    scroller.scrollLeft -= visibleLeft - rect.left;
  } else if (rect.right > visibleRight) {
    scroller.scrollLeft += rect.right - visibleRight;
  }
}

function fadeMask({ left, right }: Overflow): CSSProperties | undefined {
  if (!left && !right) {
    return undefined;
  }
  const start = left ? `transparent, black ${fadeSize}px` : 'black';
  const end = right ? `black calc(100% - ${fadeSize}px), transparent` : 'black';
  const mask = `linear-gradient(to right, ${start}, ${end})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * Keeps the active tab visible in a horizontally scrolling strip, maps vertical wheel
 * movement to horizontal scrolling, and returns an edge-fade mask for hidden overflow.
 */
export function useTabStripScroll(
  scrollerRef: RefObject<HTMLElement | null>,
  activeId: string | undefined,
): CSSProperties | undefined {
  const [overflow, setOverflow] = useState<Overflow>(noOverflow);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    const update = () => {
      setOverflow((previous) => {
        const next = readOverflow(scroller);
        return next.left === previous.left && next.right === previous.right ? previous : next;
      });
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.cancelable || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
        return;
      }
      const previous = scroller.scrollLeft;
      scroller.scrollLeft += event.deltaY;
      if (scroller.scrollLeft !== previous) {
        event.preventDefault();
      }
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    scroller.addEventListener('wheel', onWheel, { passive: false });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            update();
            revealTab(scroller, undefined);
          });
    observer?.observe(scroller);
    // Opening or closing tabs can change the overflow without resizing the strip itself.
    const mutations =
      typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(update);
    mutations?.observe(scroller, { childList: true });
    return () => {
      scroller.removeEventListener('scroll', update);
      scroller.removeEventListener('wheel', onWheel);
      observer?.disconnect();
      mutations?.disconnect();
    };
  }, [scrollerRef]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller) {
      revealTab(scroller, activeId);
    }
  }, [scrollerRef, activeId]);

  return fadeMask(overflow);
}
