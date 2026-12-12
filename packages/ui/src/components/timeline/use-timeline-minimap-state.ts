import { type KeyboardEvent, type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  buildTimelineMinimapMarks,
  resolveTimelineMinimapCurrentIndex,
  resolveTimelineMinimapIndexFromPointer,
  resolveTimelineMinimapMarkCount,
  resolveTimelineMinimapMarkIndex,
  resolveTimelineMinimapTopPercent,
  TIMELINE_MINIMAP_MIN_ITEMS,
  type TimelineMinimapItem,
} from './timeline-minimap-logic';

export interface UseTimelineMinimapInput {
  readonly items: readonly TimelineMinimapItem[];
  readonly visibleStart: number | null;
  readonly visibleEnd: number | null;
  readonly atEnd: boolean;
  readonly onSelect: (item: TimelineMinimapItem) => void;
  readonly onWheel?: (event: WheelEvent) => void;
}

export function useTimelineMinimapState({
  items,
  visibleStart,
  visibleEnd,
  atEnd,
  onSelect,
  onWheel,
}: UseTimelineMinimapInput) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [railHeight, setRailHeight] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const visible = items.length >= TIMELINE_MINIMAP_MIN_ITEMS;

  useEffect(() => {
    const node = rootRef.current;
    if (!node || !onWheel) {
      return;
    }
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => node.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    const rail = railRef.current;
    if (!rail) {
      return;
    }
    const update = () => setRailHeight(rail.getBoundingClientRect().height);
    update();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [visible]);

  const rowIndices = useMemo(() => items.map((item) => item.rowIndex), [items]);
  const currentIndex = useMemo(
    () => resolveTimelineMinimapCurrentIndex({ visibleStart, visibleEnd, rowIndices }),
    [rowIndices, visibleEnd, visibleStart],
  );
  const resolvedActive = activeIndex !== null && activeIndex < items.length ? activeIndex : null;
  const activeItem = resolvedActive !== null ? items[resolvedActive] : undefined;
  const previousItem =
    currentIndex !== null && currentIndex > 0 ? items[currentIndex - 1] : undefined;
  const nextItem =
    currentIndex !== null && !atEnd && currentIndex + 1 < items.length
      ? items[currentIndex + 1]
      : undefined;

  const markCount = resolveTimelineMinimapMarkCount(items.length, railHeight);
  const marks = useMemo(
    () => buildTimelineMinimapMarks(items, markCount, visibleStart, visibleEnd),
    [items, markCount, visibleEnd, visibleStart],
  );
  const activeMarkIndex =
    resolvedActive === null
      ? null
      : resolveTimelineMinimapMarkIndex(resolvedActive, items.length, markCount);
  const activeTopPercent =
    resolvedActive === null ? 0 : resolveTimelineMinimapTopPercent(resolvedActive, items.length);

  const resolveFromPointer = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return resolveTimelineMinimapIndexFromPointer({
      itemCount: items.length,
      railTop: rect.top,
      railHeight: rect.height,
      pointerY: event.clientY,
    });
  });

  const handleMouseMove = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (event.buttons === 0) {
      setActiveIndex(resolveFromPointer(event));
    }
  });
  const handleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const idx = resolveFromPointer(event);
    if (idx !== null && items[idx]) {
      onSelect(items[idx]);
    }
    event.currentTarget.blur();
  });
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((c) => Math.min(items.length - 1, (c ?? 0) + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((c) => Math.max(0, (c ?? 0) - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(items.length - 1);
    } else if ((event.key === 'Enter' || event.key === ' ') && activeItem) {
      event.preventDefault();
      onSelect(activeItem);
    }
  });
  const handleFocus = usePersistCallback(() => setActiveIndex((c) => c ?? currentIndex ?? 0));
  const handleBlur = usePersistCallback(() => setActiveIndex(null));
  const handleMouseDown = usePersistCallback((event: MouseEvent<HTMLButtonElement>) =>
    event.preventDefault(),
  );
  const handleSelectPrev = usePersistCallback(() => {
    if (previousItem) {
      onSelect(previousItem);
    }
  });
  const handleSelectNext = usePersistCallback(() => {
    if (nextItem) {
      onSelect(nextItem);
    }
  });

  return {
    rootRef,
    railRef,
    visible,
    marks,
    markCount,
    activeMarkIndex,
    activeItem,
    activeTopPercent,
    previousItem,
    nextItem,
    handleFocus,
    handleBlur,
    handleMouseMove,
    handleMouseDown,
    handleClick,
    handleKeyDown,
    handleSelectPrev,
    handleSelectNext,
  };
}
