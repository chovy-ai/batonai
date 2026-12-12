import { type Range, useVirtualizer } from '@tanstack/react-virtual';
import { type FocusEvent, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  defaultEstimateSize,
  defaultRowHeight,
  rangeWithActiveItem,
} from '../virtual-list/virtual-list-helpers';

export const collectionHeaderHeight = defaultRowHeight;
const fullRenderLimit = 40;
const initialRect = { width: 0, height: 360 };

export function useCollectionWindow(ids: readonly string[], loading: boolean) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [focusedId, setFocusedId] = useState<string>();
  const enabled = !loading && ids.length > fullRenderLimit;
  const focused = useMemo(
    () => (focusedId === undefined ? -1 : ids.indexOf(focusedId)),
    [ids, focusedId],
  );
  const getScrollElement = useMemo(() => () => viewportRef.current, []);
  const getItemKey = useMemo(() => (index: number) => ids[index] ?? index, [ids]);
  const rangeExtractor = useMemo(
    () => (range: Range) => rangeWithActiveItem(range, focused),
    [focused],
  );
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: ids.length,
    enabled,
    estimateSize: defaultEstimateSize,
    getScrollElement,
    getItemKey,
    initialRect,
    rangeExtractor,
    scrollMargin: collectionHeaderHeight,
  });
  const trackFocus = usePersistCallback((event: FocusEvent<HTMLTableSectionElement>) => {
    const index = event.target.closest<HTMLTableRowElement>('tr[data-index]')?.dataset.index;
    setFocusedId(index === undefined ? undefined : ids[Number(index)]);
  });
  const clearFocus = usePersistCallback((event: FocusEvent<HTMLTableSectionElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocusedId(undefined);
    }
  });
  return { enabled, virtualizer, viewportRef, trackFocus, clearFocus };
}

export function collectionGap(next: number, previous?: number) {
  return Math.max(0, next - (previous ?? collectionHeaderHeight));
}
