import { type Range, useVirtualizer } from '@tanstack/react-virtual';
import { type RefObject, useMemo } from 'react';
import { rangeWithActiveItem } from '../virtual-list/virtual-list-helpers';
import type { FileTreeRow } from './file-tree-types';

const initialRect = { width: 0, height: 360 };
const estimateSize = () => 24;

export function useFileTreeWindow(
  tree: RefObject<HTMLDivElement | null>,
  rows: readonly FileTreeRow[],
  activeIndex: number,
) {
  const virtualized = rows.length > 40;
  const getScrollElement = useMemo(() => () => tree.current, [tree]);
  const getItemKey = useMemo(() => (index: number) => rows[index]?.node.id ?? index, [rows]);
  const rangeExtractor = useMemo(
    () => (range: Range) => rangeWithActiveItem(range, activeIndex),
    [activeIndex],
  );
  const virtualizer = useVirtualizer({
    count: rows.length,
    enabled: virtualized,
    getScrollElement,
    getItemKey,
    estimateSize,
    rangeExtractor,
    initialRect,
  });
  return { virtualized, virtualizer };
}
