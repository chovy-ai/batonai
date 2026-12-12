import { type RefObject, useEffect, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';

export interface TabBarScrollState {
  readonly hasOverflow: boolean;
  readonly canScrollLeft: boolean;
  readonly canScrollRight: boolean;
}

export function useTabBarScroll(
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
    const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const next: TabBarScrollState = {
      hasOverflow: maxScroll > 2,
      canScrollLeft: vp.scrollLeft > 2,
      canScrollRight: vp.scrollLeft < maxScroll - 2,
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
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && vp.scrollWidth > vp.clientWidth) {
        vp.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    };
    vp.addEventListener('scroll', onScroll, { passive: true });
    vp.addEventListener('wheel', onWheel, { passive: false });
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updateScrollState);
    observer?.observe(vp);
    if (vp.firstElementChild) {
      observer?.observe(vp.firstElementChild);
    }
    return () => {
      vp.removeEventListener('scroll', onScroll);
      vp.removeEventListener('wheel', onWheel);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (surfaceCount >= 0) {
      updateScrollState();
    }
  }, [surfaceCount]);

  useEffect(() => {
    if (!activeSurfaceId || !scrollRootRef.current) {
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
  }, [activeSurfaceId, scrollRootRef]);

  const scrollLeft = usePersistCallback(() => {
    getViewport()?.scrollBy({ left: -160, behavior: 'smooth' });
  });

  const scrollRight = usePersistCallback(() => {
    getViewport()?.scrollBy({ left: 160, behavior: 'smooth' });
  });

  return { scrollState, scrollLeft, scrollRight };
}
