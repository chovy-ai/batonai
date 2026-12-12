import { useVirtualizer } from '@tanstack/react-virtual';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

const initialRect = { width: 0, height: 576 };
export function useTextRowWindow<T extends HTMLElement>(count: number, density?: string) {
  const viewport = useRef<T | null>(null);
  const enabled = count > 80;
  const estimate = density === 'card' ? 17.875 : 21.125;
  const [rowHeight, setRowHeight] = useState(estimate);
  const getScrollElement = useMemo(() => () => viewport.current, []);
  const estimateSize = useMemo(() => () => rowHeight, [rowHeight]);
  const virtualizer = useVirtualizer({
    count,
    enabled,
    getScrollElement,
    estimateSize,
    initialRect,
  });
  useLayoutEffect(() => {
    if (enabled && viewport.current) {
      const height = Number.parseFloat(getComputedStyle(viewport.current).lineHeight);
      setRowHeight(height > 0 ? height : estimate);
    }
  }, [enabled, estimate]);
  useLayoutEffect(() => {
    if (enabled && rowHeight > 0) {
      virtualizer.measure();
    }
  }, [enabled, rowHeight, virtualizer]);
  return { viewport, enabled, rowHeight, virtualizer };
}

/** Keeps the width of off-screen rows available to the horizontal scrollbar. */
export function widestRow<T>(rows: readonly T[], text: (row: T) => string): T | undefined {
  let widest: T | undefined;
  let width = -1;
  for (const row of rows) {
    let columns = 0;
    for (const char of text(row)) {
      columns +=
        char === '\t' ? 8 - (columns % 8) : char.length > 1 || char.charCodeAt(0) >= 0x2e80 ? 2 : 1;
    }
    if (columns > width) {
      width = columns;
      widest = row;
    }
  }
  return widest;
}
