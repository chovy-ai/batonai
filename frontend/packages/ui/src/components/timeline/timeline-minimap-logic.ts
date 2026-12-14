export interface TimelineMinimapItem {
  readonly id: string;
  readonly rowIndex: number;
  readonly userText?: string;
  readonly assistantText?: string;
}

const TIMELINE_MINIMAP_ITEM_SPACING = 8;
export const TIMELINE_MINIMAP_MIN_ITEMS = 2;
export const TIMELINE_MINIMAP_TARGET_OFFSET = 24;
const TIMELINE_MINIMAP_MAX_HEIGHT_CSS = 'max(4rem, calc(100% - 14.75rem))';
const TIMELINE_MINIMAP_PERSISTENT_GUTTER = 48;
const TIMELINE_MINIMAP_MIN_MARK_SPACING = 5;
const TIMELINE_MINIMAP_HIT_STRIP_LEFT = 24;
const TIMELINE_MINIMAP_HIT_STRIP_MAX_WIDTH = 40;
const TIMELINE_MINIMAP_NAVIGATION_REACH = 14;

export function resolveTimelineMinimapHeightStyle(itemCount: number): string {
  const naturalHeight = Math.max(1, (itemCount - 1) * TIMELINE_MINIMAP_ITEM_SPACING);
  return `min(${naturalHeight}px, ${TIMELINE_MINIMAP_MAX_HEIGHT_CSS})`;
}

export function resolveTimelineMinimapTopPercent(index: number, itemCount: number): number {
  if (itemCount <= 1) {
    return 0;
  }
  return (Math.max(0, Math.min(index, itemCount - 1)) / (itemCount - 1)) * 100;
}

export function resolveTimelineMinimapMarkCount(itemCount: number, railHeight: number): number {
  if (railHeight <= 0) {
    return itemCount;
  }
  const capacity = Math.floor(railHeight / TIMELINE_MINIMAP_MIN_MARK_SPACING) + 1;
  return Math.min(itemCount, Math.max(2, capacity));
}

export function resolveTimelineMinimapMarkIndex(
  itemIndex: number,
  itemCount: number,
  markCount: number,
): number {
  if (markCount >= itemCount) {
    return itemIndex;
  }
  return Math.round((itemIndex / (itemCount - 1)) * (markCount - 1));
}

export function resolveTimelineMinimapIndexFromPointer(input: {
  readonly itemCount: number;
  readonly railTop: number;
  readonly railHeight: number;
  readonly pointerY: number;
}): number | null {
  if (input.itemCount <= 0 || input.railHeight <= 0) {
    return null;
  }
  if (input.itemCount === 1) {
    return 0;
  }
  const progress = Math.max(0, Math.min(1, (input.pointerY - input.railTop) / input.railHeight));
  return Math.max(0, Math.min(input.itemCount - 1, Math.round(progress * (input.itemCount - 1))));
}

export function isTimelineMinimapTurnVisible(
  turnStartRowIndex: number,
  nextTurnStartRowIndex: number | undefined,
  visibleStart: number | null | undefined,
  visibleEnd: number | null | undefined,
): boolean {
  return (
    visibleStart != null &&
    visibleEnd != null &&
    turnStartRowIndex <= visibleEnd &&
    (nextTurnStartRowIndex === undefined || nextTurnStartRowIndex > visibleStart)
  );
}

export function resolveTimelineMinimapCurrentIndex(input: {
  readonly visibleStart: number | null | undefined;
  readonly visibleEnd: number | null | undefined;
  readonly rowIndices: readonly number[];
}): number | null {
  if (input.visibleStart == null || input.visibleEnd == null) {
    return null;
  }
  let precedingIndex: number | null = null;
  for (const [index, rowIndex] of input.rowIndices.entries()) {
    if (rowIndex >= input.visibleStart) {
      return rowIndex <= input.visibleEnd ? index : precedingIndex;
    }
    precedingIndex = index;
  }
  return precedingIndex;
}

export function resolveTimelineMinimapHasPersistentGutter(sideGutter: number): boolean {
  return sideGutter >= TIMELINE_MINIMAP_PERSISTENT_GUTTER;
}

export function resolveTimelineMinimapHitStrip(measuredSideGutter: number): {
  readonly left: number;
  readonly width: number;
} {
  const sideGutter = Number.isFinite(measuredSideGutter)
    ? Math.max(0, Math.floor(measuredSideGutter))
    : 0;
  if (sideGutter < TIMELINE_MINIMAP_HIT_STRIP_LEFT + TIMELINE_MINIMAP_NAVIGATION_REACH) {
    return { left: 4, width: Math.min(16, Math.max(8, sideGutter)) };
  }
  return {
    left: TIMELINE_MINIMAP_HIT_STRIP_LEFT,
    width: Math.min(
      TIMELINE_MINIMAP_HIT_STRIP_MAX_WIDTH,
      sideGutter - TIMELINE_MINIMAP_HIT_STRIP_LEFT,
    ),
  };
}

export function resolveTimelineMinimapNavigationInteractive(width: number): boolean {
  return width >= TIMELINE_MINIMAP_NAVIGATION_REACH;
}

export interface TimelineMinimapMark {
  readonly items: TimelineMinimapItem[];
  readonly inView: boolean;
}

export function buildTimelineMinimapMarks(
  items: readonly TimelineMinimapItem[],
  markCount: number,
  visibleStart: number | null,
  visibleEnd: number | null,
): readonly TimelineMinimapMark[] {
  const grouped: { items: TimelineMinimapItem[]; inView: boolean }[] = Array.from(
    { length: markCount },
    () => ({ items: [], inView: false }),
  );
  items.forEach((item, index) => {
    const mIdx = resolveTimelineMinimapMarkIndex(index, items.length, markCount);
    const bucket = grouped[mIdx];
    if (!bucket) {
      return;
    }
    bucket.items.push(item);
    if (
      isTimelineMinimapTurnVisible(
        item.rowIndex,
        items[index + 1]?.rowIndex,
        visibleStart,
        visibleEnd,
      )
    ) {
      bucket.inView = true;
    }
  });
  return grouped;
}

/**
 * Directly updates `data-in-view="true|false"` on minimap strip DOM elements without triggering
 * a React state update on every scroll tick.
 */
export function syncTimelineMinimapInView(
  stripMap: ReadonlyMap<string, HTMLSpanElement>,
  items: readonly TimelineMinimapItem[],
  visibleStart: number | null,
  visibleEnd: number | null,
): void {
  const inViewNodes = new Set<HTMLSpanElement>();
  items.forEach((item, index) => {
    const node = stripMap.get(item.id);
    if (!node) {
      return;
    }
    if (
      isTimelineMinimapTurnVisible(
        item.rowIndex,
        items[index + 1]?.rowIndex,
        visibleStart,
        visibleEnd,
      )
    ) {
      inViewNodes.add(node);
    }
  });
  for (const node of new Set(stripMap.values())) {
    const nextValue = inViewNodes.has(node) ? 'true' : 'false';
    if (node.dataset.inView !== nextValue) {
      node.dataset.inView = nextValue;
    }
  }
}
