import { type RefObject, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';

const TAB_SCROLL_EDGE_TOLERANCE = 1;

export interface TabBarScrollState {
  readonly hasOverflow: boolean;
  readonly canScrollLeft: boolean;
  readonly canScrollRight: boolean;
}

export function useTabBarScroll(
  stripRef: RefObject<HTMLDivElement | null>,
  scrollRootRef: RefObject<HTMLDivElement | null>,
  surfaceCount: number,
  activeSurfaceId: string | null,
) {
  const [scrollState, setScrollState] = useState<TabBarScrollState>({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  const getViewport = usePersistCallback(
    () =>
      scrollRootRef.current?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ??
      null,
  );

  const updateScrollState = usePersistCallback(() => {
    const vp = getViewport();
    if (!vp) {
      return;
    }
    const availableWidth = stripRef.current?.clientWidth || vp.clientWidth;
    const hasOverflow = vp.scrollWidth - availableWidth > TAB_SCROLL_EDGE_TOLERANCE;
    const next: TabBarScrollState = {
      hasOverflow,
      canScrollLeft: hasOverflow && vp.scrollLeft > TAB_SCROLL_EDGE_TOLERANCE,
      canScrollRight:
        hasOverflow && vp.scrollLeft + vp.clientWidth < vp.scrollWidth - TAB_SCROLL_EDGE_TOLERANCE,
    };
    setScrollState((prev) =>
      prev.hasOverflow === next.hasOverflow &&
      prev.canScrollLeft === next.canScrollLeft &&
      prev.canScrollRight === next.canScrollRight
        ? prev
        : next,
    );
  });

  useEffect(() => {
    const vp = getViewport();
    if (!vp) {
      return;
    }
    updateScrollState();
    const onScroll = () => updateScrollState();
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        return;
      }
      let delta = event.deltaY;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
        delta *= 16;
      } else if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) {
        delta *= vp.clientWidth;
      }
      const previousScrollLeft = vp.scrollLeft;
      vp.scrollLeft += delta;
      if (vp.scrollLeft === previousScrollLeft) {
        return;
      }
      event.preventDefault();
      updateScrollState();
    };
    vp.addEventListener('scroll', onScroll, { passive: true });
    vp.addEventListener('wheel', onWheel, { passive: false });
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updateScrollState);
    if (stripRef.current) {
      observer?.observe(stripRef.current);
    }
    observer?.observe(vp);
    if (vp.firstElementChild) {
      observer?.observe(vp.firstElementChild);
    }
    return () => {
      vp.removeEventListener('scroll', onScroll);
      vp.removeEventListener('wheel', onWheel);
      observer?.disconnect();
    };
  }, [stripRef]);

  useEffect(() => {
    if (surfaceCount >= 0) {
      updateScrollState();
    }
  }, [surfaceCount]);

  useEffect(() => {
    if (!activeSurfaceId || !scrollState.hasOverflow || !scrollRootRef.current) {
      return;
    }
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(activeSurfaceId)
        : activeSurfaceId.replace(/"/g, '\\"');
    const activeEl = scrollRootRef.current.querySelector<HTMLElement>(
      `[data-surface-id="${escaped}"]`,
    );
    activeEl?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeSurfaceId, scrollRootRef, scrollState.hasOverflow]);

  const scrollByDirection = usePersistCallback((direction: -1 | 1) => {
    const vp = getViewport();
    if (!vp) {
      return;
    }
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    vp.scrollBy({
      left: direction * Math.max(120, vp.clientWidth * 0.75),
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  });

  const scrollLeft = usePersistCallback(() => scrollByDirection(-1));
  const scrollRight = usePersistCallback(() => scrollByDirection(1));

  return { scrollState, scrollLeft, scrollRight };
}
