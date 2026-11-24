import { type Range, useVirtualizer } from '@tanstack/react-virtual';
import {
  type FocusEvent,
  type Key,
  memo,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  defaultEstimateSize,
  defaultGetItemKey,
  measureRowHeight,
  observeScrollRect,
  rangeWithActiveItem,
  resolveScrollBehavior,
  type VirtualListScrollOptions,
} from './virtual-list-helpers';

export type { VirtualListScrollOptions };

export interface VirtualListHandle {
  scrollToIndex: (index: number, options?: VirtualListScrollOptions) => void;
  scrollToOffset: (offset: number, options?: Pick<VirtualListScrollOptions, 'behavior'>) => void;
  getScrollOffset: () => number;
}

export interface VirtualListProps {
  ref?: Ref<VirtualListHandle>;
  count: number;
  renderItem: (index: number) => ReactNode;
  getItemKey?: (index: number) => Key;
  /** Estimated row height in pixels. Defaults to 36 (--baton-row-height). */
  estimateSize?: (index: number) => number;
  /** Measure rendered items dynamically via ResizeObserver for variable-height rows. Default false. */
  dynamicHeight?: boolean;
  overscan?: number;
  gap?: number;
  /** Accessible name for the list region. */
  label: string;
  onEndReached?: () => void;
  endReachedThreshold?: number;
  footer?: ReactNode;
  /** Fallback viewport height in px before DOM measurement (useful for SSR/tests). Default 360. */
  initialHeight?: number;
}

export const VirtualList = memo(function VirtualList({
  ref,
  count,
  renderItem,
  getItemKey,
  estimateSize,
  dynamicHeight = false,
  overscan = 5,
  gap = 0,
  label,
  onEndReached,
  endReachedThreshold = 5,
  footer,
  initialHeight = 360,
}: VirtualListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastEndReachedCount = useRef<number>(-1);
  const [focus, setFocus] = useState<{ index: number; key: Key }>();

  const getScrollElement = useMemo(() => () => scrollRef.current, []);
  const initialRect = useMemo(() => ({ width: 0, height: initialHeight }), [initialHeight]);
  const keyAt = getItemKey ?? defaultGetItemKey;
  const focusedIndex =
    focus && focus.index < count && keyAt(focus.index) === focus.key ? focus.index : -1;
  const rangeExtractor = useMemo(
    () => (range: Range) => rangeWithActiveItem(range, focusedIndex),
    [focusedIndex],
  );
  const trackFocus = usePersistCallback((event: FocusEvent<HTMLUListElement>) => {
    const item = event.target.closest<HTMLLIElement>('li[data-index]');
    if (item?.parentElement === event.currentTarget) {
      const index = Number(item.dataset.index);
      setFocus({ index, key: keyAt(index) });
    }
  });
  const clearFocus = usePersistCallback((event: FocusEvent<HTMLUListElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocus(undefined);
    }
  });

  const virtualizer = useVirtualizer({
    count,
    getScrollElement,
    estimateSize: estimateSize ?? defaultEstimateSize,
    getItemKey: keyAt,
    rangeExtractor,
    measureElement: measureRowHeight,
    observeElementRect: observeScrollRect,
    overscan,
    gap,
    initialRect,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const lastVisibleIndex = virtualizer.range
    ? Math.min(count - 1, virtualizer.range.endIndex + overscan)
    : -1;

  useEffect(() => {
    if (!onEndReached || count <= 0 || lastVisibleIndex < 0) {
      return;
    }
    const nearEnd = lastVisibleIndex >= count - 1 - endReachedThreshold;
    if (!nearEnd) {
      lastEndReachedCount.current = -1;
      return;
    }
    if (lastEndReachedCount.current !== count) {
      lastEndReachedCount.current = count;
      onEndReached();
    }
  }, [count, lastVisibleIndex, endReachedThreshold, onEndReached]);

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index, options) => {
        virtualizer.scrollToIndex(index, {
          ...options,
          behavior: resolveScrollBehavior(options?.behavior),
        });
      },
      scrollToOffset: (offset, options) => {
        virtualizer.scrollToOffset(offset, {
          ...options,
          behavior: resolveScrollBehavior(options?.behavior),
        });
      },
      getScrollOffset: () => scrollRef.current?.scrollTop ?? virtualizer.scrollOffset ?? 0,
    }),
    [virtualizer],
  );

  const totalSize = virtualizer.getTotalSize();

  return (
    <div
      ref={scrollRef}
      data-slot="virtual-list"
      className="baton-scrollbar size-full min-h-0 overflow-y-auto overscroll-contain"
    >
      <ul
        aria-label={label}
        style={{ height: totalSize }}
        className="relative m-0 w-full list-none p-0"
        onFocus={trackFocus}
        onBlur={clearFocus}
      >
        {virtualItems.map((virtualItem) => (
          <li
            key={virtualItem.key}
            ref={dynamicHeight ? virtualizer.measureElement : undefined}
            data-index={virtualItem.index}
            aria-setsize={count}
            aria-posinset={virtualItem.index + 1}
            style={{ transform: `translateY(${virtualItem.start}px)` }}
            className="absolute top-0 left-0 w-full"
          >
            {renderItem(virtualItem.index)}
          </li>
        ))}
      </ul>
      {footer}
    </div>
  );
});
