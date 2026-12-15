import { defaultRangeExtractor, type Range, useVirtualizer } from '@tanstack/react-virtual';
import {
  type Ref,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { readTimelineScrollState, saveTimelineScrollState } from './timeline-scroll-memory';

export interface TimelineViewportVisibleRange {
  readonly start: number;
  readonly end: number;
  readonly atEnd: boolean;
}

export interface TimelineViewportHandle {
  readonly scrollToIndex: (index: number, align?: 'start' | 'center' | 'end' | 'auto') => void;
  readonly scrollToEntryId: (
    entryId: string,
    align?: 'start' | 'center' | 'end' | 'auto',
  ) => boolean;
  readonly scrollToOffset: (offset: number, behavior?: ScrollBehavior) => void;
  readonly getScrollElement: () => HTMLDivElement | null;
}

const FOLLOW_REARM_THRESHOLD_PX = 40;
const SHOW_JUMP_DEBOUNCE_MS = 150;

function collectSelectedEntryIds(viewport: HTMLElement): string[] {
  const doc = viewport.ownerDocument;
  const selection = doc.getSelection();
  const range =
    selection && !selection.isCollapsed && selection.rangeCount > 0
      ? selection.getRangeAt(0)
      : null;
  if (!range?.intersectsNode(viewport)) {
    return [];
  }
  const ids: string[] = [];
  for (const row of viewport.querySelectorAll<HTMLElement>('[data-entry-id]')) {
    const id = row.dataset.entryId;
    if (id && range.intersectsNode(row)) {
      ids.push(id);
    }
  }
  return ids;
}

function mergePinnedAndSelectedIndices(
  base: readonly number[],
  alwaysRenderIds: ReadonlySet<string> | undefined,
  selectedRowIds: readonly string[],
  keyToIndex: ReadonlyMap<string, number>,
  itemCount: number,
): number[] {
  const hasPinned = Boolean(alwaysRenderIds && alwaysRenderIds.size > 0);
  const hasSelected = selectedRowIds.length > 0;
  if (!hasPinned && !hasSelected) {
    return [...base];
  }
  const merged = new Set(base);
  for (const id of alwaysRenderIds ?? []) {
    const idx = keyToIndex.get(id);
    if (idx !== undefined && idx >= 0 && idx < itemCount) {
      merged.add(idx);
    }
  }
  const selectedIndices = selectedRowIds
    .map((id) => keyToIndex.get(id))
    .filter((idx): idx is number => idx !== undefined);
  if (selectedIndices.length > 0) {
    const first = Math.min(...selectedIndices);
    const last = Math.max(...selectedIndices);
    for (let idx = first; idx <= last; idx += 1) {
      merged.add(idx);
    }
  }
  return Array.from(merged).sort((a, b) => a - b);
}

export function useTimelineViewportController<T>(input: {
  readonly items: readonly T[];
  readonly getItemKey?: (item: T, index: number) => string;
  readonly isVirtualized: boolean;
  readonly alwaysRenderIds?: ReadonlySet<string>;
  readonly sessionKey?: string;
  readonly autoFollowKey?: string | number;
  readonly anchorEntryId?: string | null;
  readonly onReleaseAnchor?: () => void;
  readonly onLoadOlder?: () => void;
  readonly onVisibleRangeChange?: (range: TimelineViewportVisibleRange) => void;
  readonly ref?: Ref<TimelineViewportHandle>;
}) {
  const {
    items,
    getItemKey,
    isVirtualized,
    alwaysRenderIds,
    sessionKey,
    autoFollowKey,
    anchorEntryId,
    onReleaseAnchor,
    onLoadOlder,
    onVisibleRangeChange,
    ref,
  } = input;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedToBottomRef = useRef(true);
  const prependAnchorRef = useRef<{ rowId: string; prevCount: number } | null>(null);
  const positionedAnchorRef = useRef<string | null>(null);
  const showJumpTimerRef = useRef<number | null>(null);
  const [showJumpButton, setShowJumpButton] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<readonly string[]>([]);

  const clearJumpTimer = usePersistCallback(() => {
    if (showJumpTimerRef.current !== null) {
      window.clearTimeout(showJumpTimerRef.current);
      showJumpTimerRef.current = null;
    }
  });

  const scheduleJumpButton = usePersistCallback((shouldShow: boolean) => {
    if (!shouldShow) {
      clearJumpTimer();
      setShowJumpButton(false);
      return;
    }
    if (showJumpTimerRef.current !== null) {
      return;
    }
    showJumpTimerRef.current = window.setTimeout(() => {
      showJumpTimerRef.current = null;
      if (!pinnedToBottomRef.current) {
        setShowJumpButton(true);
      }
    }, SHOW_JUMP_DEBOUNCE_MS);
  });

  useEffect(() => () => clearJumpTimer(), []);

  useEffect(() => {
    const viewport = scrollRef.current;
    if (!viewport) {
      return;
    }
    const doc = viewport.ownerDocument;
    const handleSelectionChange = () => {
      const next = collectSelectedEntryIds(viewport);
      setSelectedRowIds((prev) =>
        prev.length === next.length && prev.every((id, idx) => id === next[idx]) ? prev : next,
      );
    };
    doc.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      doc.removeEventListener('selectionchange', handleSelectionChange);
      setSelectedRowIds([]);
    };
  }, []);

  const keyToIndex = useMemo(() => {
    const map = new Map<string, number>();
    if (getItemKey) {
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (item !== undefined) {
          map.set(getItemKey(item, index), index);
        }
      }
    }
    return map;
  }, [getItemKey, items]);

  const rangeExtractor = useMemo(
    () => (range: Range) =>
      mergePinnedAndSelectedIndices(
        defaultRangeExtractor(range),
        alwaysRenderIds,
        selectedRowIds,
        keyToIndex,
        items.length,
      ),
    [alwaysRenderIds, items.length, keyToIndex, selectedRowIds],
  );

  const virtualizer = useVirtualizer({
    count: isVirtualized ? items.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 96,
    overscan: 6,
    getItemKey: (index) => {
      const item = items[index];
      return item !== undefined && getItemKey ? getItemKey(item, index) : index;
    },
    rangeExtractor,
  });

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex(index, align = 'start') {
        if (isVirtualized && index >= 0 && index < items.length) {
          virtualizer.scrollToIndex(index, { align });
        }
      },
      scrollToEntryId(entryId, align = 'start') {
        const index = keyToIndex.get(entryId);
        if (index !== undefined && isVirtualized) {
          virtualizer.scrollToIndex(index, { align });
          return true;
        }
        const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(entryId) : entryId;
        const el = scrollRef.current?.querySelector<HTMLElement>(`[data-entry-id="${escaped}"]`);
        if (el) {
          el.scrollIntoView({ block: align === 'center' ? 'center' : 'start', behavior: 'smooth' });
          return true;
        }
        return false;
      },
      scrollToOffset(offset, behavior = 'auto') {
        scrollRef.current?.scrollTo({ top: Math.max(0, offset), behavior });
      },
      getScrollElement: () => scrollRef.current,
    }),
    [isVirtualized, items.length, keyToIndex, virtualizer],
  );

  const emitScrollState = usePersistCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atEnd = distanceFromBottom <= FOLLOW_REARM_THRESHOLD_PX;
    pinnedToBottomRef.current = atEnd;
    scheduleJumpButton(!atEnd);

    const vItems = virtualizer.getVirtualItems();
    const visibleStart = vItems.find((v) => v.end > el.scrollTop)?.index ?? 0;
    const visibleEnd =
      [...vItems].reverse().find((v) => v.start < el.scrollTop + el.clientHeight)?.index ??
      Math.max(0, items.length - 1);
    onVisibleRangeChange?.({ start: visibleStart, end: visibleEnd, atEnd });

    if (sessionKey) {
      const firstRow = vItems.find((v) => v.end > el.scrollTop);
      const item = firstRow ? items[firstRow.index] : undefined;
      saveTimelineScrollState(sessionKey, {
        rowId:
          item !== undefined && getItemKey && firstRow
            ? getItemKey(item, firstRow.index)
            : undefined,
        offsetWithinRow: firstRow ? el.scrollTop - firstRow.start : 0,
        scrollTop: el.scrollTop,
        atEnd,
      });
    }
  });

  useLayoutEffect(() => {
    clearJumpTimer();
    positionedAnchorRef.current = null;
    if (!sessionKey) {
      return;
    }
    const saved = readTimelineScrollState(sessionKey);
    const el = scrollRef.current;
    if (!el || !saved) {
      pinnedToBottomRef.current = true;
      setShowJumpButton(false);
      return;
    }
    if (saved.atEnd) {
      pinnedToBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
      setShowJumpButton(false);
    } else {
      pinnedToBottomRef.current = false;
      el.scrollTop = saved.scrollTop;
      setShowJumpButton(true);
    }
  }, [sessionKey]);

  const handleLoadOlder = usePersistCallback(() => {
    const el = scrollRef.current;
    const firstVisible = virtualizer.getVirtualItems().find((v) => el && v.end > el.scrollTop);
    if (el && firstVisible && getItemKey && items[firstVisible.index] !== undefined) {
      prependAnchorRef.current = {
        rowId: getItemKey(items[firstVisible.index] as T, firstVisible.index),
        prevCount: items.length,
      };
    }
    onLoadOlder?.();
  });

  useLayoutEffect(() => {
    const anchor = prependAnchorRef.current;
    if (!anchor || items.length <= anchor.prevCount) {
      return;
    }
    prependAnchorRef.current = null;
    const nextIndex = keyToIndex.get(anchor.rowId);
    if (nextIndex !== undefined && isVirtualized) {
      virtualizer.scrollToIndex(nextIndex, { align: 'start' });
    }
  }, [isVirtualized, items.length, keyToIndex, virtualizer]);

  useEffect(() => {
    if (!anchorEntryId) {
      positionedAnchorRef.current = null;
      return;
    }
    if (positionedAnchorRef.current === anchorEntryId) {
      return;
    }
    const anchorIdx = keyToIndex.get(anchorEntryId);
    if (anchorIdx === undefined && isVirtualized) {
      return;
    }
    positionedAnchorRef.current = anchorEntryId;
    const frame = window.requestAnimationFrame(() => {
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (isVirtualized && anchorIdx !== undefined) {
        virtualizer.scrollToIndex(anchorIdx, {
          align: 'start',
          behavior: reducedMotion ? 'auto' : 'smooth',
        });
        return;
      }
      const escaped =
        typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(anchorEntryId) : anchorEntryId;
      const el = scrollRef.current?.querySelector<HTMLElement>(`[data-entry-id="${escaped}"]`);
      el?.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [anchorEntryId, isVirtualized, keyToIndex, virtualizer]);

  useEffect(() => {
    if (autoFollowKey === undefined || anchorEntryId) {
      return;
    }
    const el = scrollRef.current;
    if (!el || !pinnedToBottomRef.current) {
      return;
    }
    el.scrollTop = el.scrollHeight;
    emitScrollState();
  }, [anchorEntryId, autoFollowKey]);

  const handleJumpToBottom = usePersistCallback(() => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    clearJumpTimer();
    positionedAnchorRef.current = null;
    onReleaseAnchor?.();
    pinnedToBottomRef.current = true;
    setShowJumpButton(false);
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion ? 'auto' : 'smooth' });
  });

  return {
    scrollRef,
    virtualizer,
    showJumpButton,
    emitScrollState,
    handleLoadOlder,
    handleJumpToBottom,
  };
}
