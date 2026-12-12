import { useVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import {
  type KeyboardEvent,
  type UIEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type WheelEvent,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { measureRowHeight } from '../virtual-list/virtual-list-helpers';
import {
  type ConversationViewportPosition,
  findCenteredItem,
  findReadingAnchor,
  type GetConversationItemAnchor,
  type GetConversationLocation,
  readingAnchorTop,
  readingPosition,
  resolveReadingAnchor,
} from './conversation-turn-position';

const endThreshold = 24;
export const conversationListStartInset = 22;
const keepDisclosurePosition = () => false;

interface PendingLocation {
  id: string;
  focusItem: boolean;
  getLocation?: GetConversationLocation;
}

const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

function isAtEnd(viewport: HTMLElement) {
  return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= endThreshold;
}

function canReachLatest(viewport: HTMLElement) {
  return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 1;
}

export function useConversationViewport(
  itemIds: readonly string[],
  virtualized: boolean,
  estimateItemHeight: number,
  getItemAnchor?: GetConversationItemAnchor,
  initialPosition?: ConversationViewportPosition,
  onPositionChange?: (position: ConversationViewportPosition | undefined) => void,
) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const savedPosition = useRef(initialPosition);
  const position = useRef(initialPosition);
  const viewportTop = useRef(0);
  const reading = useRef<ReturnType<typeof findReadingAnchor>>(undefined);
  const follow = useRef(initialPosition === undefined);
  const lastTop = useRef(0);
  const adjustedTop = useRef<number | undefined>(undefined);
  const restoring = useRef(false);
  const pending = useRef<PendingLocation | undefined>(undefined);
  const disclosureFrame = useRef<number | undefined>(undefined);
  const [canJump, setCanJump] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [locatedId, setLocatedId] = useState<string>();
  const [measuringDisclosure, setMeasuringDisclosure] = useState(false);
  const previousList = useRef({ virtualized, firstId: itemIds[0] });

  const getScrollElement = useMemo(() => () => viewportRef.current, []);
  const getItemKey = useMemo(() => (index: number) => itemIds[index] ?? index, [itemIds]);
  const estimateSize = useMemo(() => () => estimateItemHeight, [estimateItemHeight]);
  const writeTop = usePersistCallback((viewport: HTMLDivElement, top: number) => {
    const before = viewport.scrollTop;
    viewport.scrollTop = top;
    lastTop.current = viewport.scrollTop;
    if (lastTop.current !== before) {
      adjustedTop.current = lastTop.current;
    }
  });
  const followMeasurement = usePersistCallback(
    (instance: Virtualizer<HTMLDivElement, HTMLLIElement>, scrolling: boolean) => {
      const viewport = instance.scrollElement;
      if (
        !scrolling &&
        follow.current &&
        disclosureFrame.current === undefined &&
        viewport &&
        !instance.isAtEnd(1)
      ) {
        writeTop(viewport, viewport.scrollHeight);
      }
    },
  );
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLLIElement>({
    enabled: virtualized,
    count: itemIds.length,
    getScrollElement,
    getItemKey,
    estimateSize,
    measureElement: measureRowHeight,
    overscan: 6,
    paddingStart: conversationListStartInset,
    anchorTo: measuringDisclosure ? 'start' : 'end',
    directDomUpdates: true,
    onChange: followMeasurement,
    scrollEndThreshold: 1,
  });
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = measuringDisclosure
    ? keepDisclosurePosition
    : undefined;
  const bindList = useMemo(
    () => (node: HTMLOListElement | null) => {
      listRef.current = node;
      virtualizer.containerRef(virtualized ? node : null);
    },
    [virtualizer, virtualized],
  );

  const recordPosition = usePersistCallback(
    (viewport: HTMLDivElement, target?: Element, keepScreenPosition: boolean = false) => {
      viewportTop.current = viewport.getBoundingClientRect().top;
      reading.current = follow.current
        ? undefined
        : findReadingAnchor(listRef.current, viewportTop.current, target, keepScreenPosition);
      position.current = follow.current
        ? undefined
        : readingPosition(viewport, reading.current?.row);
      onPositionChange?.(position.current);
    },
  );

  const maintainReadingAnchor = usePersistCallback((viewport: HTMLDivElement) => {
    const anchor = resolveReadingAnchor(listRef.current, reading.current);
    if (!anchor) {
      if (!savedPosition.current) {
        recordPosition(viewport);
      }
      return;
    }
    const top = viewport.getBoundingClientRect().top;
    const desiredTop =
      anchor.screenTop === undefined
        ? top + anchor.offset
        : Math.max(anchor.screenTop, top + Math.min(0, anchor.offset));
    const delta = readingAnchorTop(anchor) - desiredTop;
    if (Math.abs(delta) > 0.5) {
      writeTop(viewport, viewport.scrollTop + delta);
    }
    reading.current =
      anchor.screenTop !== undefined && desiredTop !== anchor.screenTop
        ? { ...anchor, screenTop: desiredTop }
        : anchor;
    viewportTop.current = top;
    position.current = readingPosition(viewport, anchor.row);
    onPositionChange?.(position.current);
  });

  const updateViewport = usePersistCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport || restoring.current || pending.current) {
      return;
    }
    if (!follow.current) {
      maintainReadingAnchor(viewport);
    } else if (disclosureFrame.current === undefined) {
      writeTop(viewport, viewport.scrollHeight);
    }
    setCanJump(!follow.current && canReachLatest(viewport));
    setScrolled(viewport.scrollTop > 2);
  });

  const cancelLocation = usePersistCallback(() => {
    savedPosition.current = undefined;
    restoring.current = false;
    virtualizer.cancelScroll();
    pending.current = undefined;
  });
  const scrollToLatest = usePersistCallback(() => {
    follow.current = true;
    cancelLocation();
    setLocatedId(undefined);
    setCanJump(false);
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.focus({ preventScroll: true });
      writeTop(viewport, viewport.scrollHeight);
      recordPosition(viewport);
    }
  });
  const centerItem = usePersistCallback(({ id, focusItem, getLocation }: PendingLocation) => {
    const viewport = viewportRef.current;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
    if (!viewport || !row) {
      return false;
    }
    const anchorRect = (getLocation?.(row) ?? getItemAnchor?.(row) ?? row).getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    writeTop(
      viewport,
      viewport.scrollTop +
        anchorRect.top +
        anchorRect.height / 2 -
        viewportRect.top -
        viewportRect.height / 2,
    );
    recordPosition(viewport);
    setCanJump(canReachLatest(viewport));
    if (focusItem) {
      row.focus({ preventScroll: true });
    }
    return true;
  });
  const scrollToItem = usePersistCallback(
    (id: string, focusItem: boolean = false, getLocation?: GetConversationLocation) => {
      const index = itemIds.indexOf(id);
      if (index < 0) {
        return;
      }
      cancelLocation();
      follow.current = false;
      setLocatedId(id);
      const target = { id, focusItem, getLocation };
      if (!centerItem(target) && virtualized) {
        pending.current = target;
        virtualizer.scrollToIndex(index, { align: 'center' });
        return () => {
          if (pending.current === target) {
            cancelLocation();
          }
        };
      }
    },
  );
  const handleScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const viewport = event.currentTarget;
    const atEnd = isAtEnd(viewport);
    setScrolled(viewport.scrollTop > 2);
    const adjusted = viewport.scrollTop === adjustedTop.current;
    adjustedTop.current = undefined;
    const movedUp = viewport.scrollTop < lastTop.current;
    const movedDown = viewport.scrollTop > lastTop.current;
    lastTop.current = viewport.scrollTop;
    if (adjusted || restoring.current || pending.current || disclosureFrame.current !== undefined) {
      return;
    }
    if (movedUp || !atEnd) {
      follow.current = false;
    } else if (movedDown) {
      follow.current = true;
    }
    setCanJump(!follow.current && canReachLatest(viewport));
    setLocatedId(
      follow.current ? undefined : findCenteredItem(listRef.current, viewport, getItemAnchor),
    );
    recordPosition(viewport);
  });
  const startNavigation = usePersistCallback((viewport: HTMLDivElement, upwards: boolean) => {
    if (pending.current || restoring.current || savedPosition.current) {
      cancelLocation();
    }
    if (upwards && viewport.scrollTop > 0 && follow.current) {
      follow.current = false;
      recordPosition(viewport);
    }
  });
  const handleWheel = usePersistCallback((event: WheelEvent<HTMLDivElement>) => {
    const viewport = event.currentTarget;
    const { deltaX, deltaY } = event;
    if (!deltaY || event.ctrlKey || event.shiftKey || Math.abs(deltaX) > Math.abs(deltaY)) {
      return;
    }
    if (
      event.target instanceof Element &&
      nestedScrollerHandlesWheel(event.target, viewport, deltaY)
    ) {
      return;
    }
    startNavigation(viewport, deltaY < 0);
  });
  const handleKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (
      !viewport ||
      event.target !== viewport ||
      !scrollKeys.has(event.key) ||
      event.defaultPrevented
    ) {
      return;
    }
    startNavigation(
      viewport,
      event.key === 'ArrowUp' ||
        event.key === 'PageUp' ||
        event.key === 'Home' ||
        (event.key === ' ' && event.shiftKey),
    );
  });
  const preservePosition = usePersistCallback((detachFromEnd: boolean, target?: Element) => {
    if (detachFromEnd) {
      follow.current = false;
    }
    const viewport = viewportRef.current;
    if (viewport && !follow.current) {
      recordPosition(viewport, target, true);
    }
    if (virtualized) {
      setMeasuringDisclosure(true);
      if (disclosureFrame.current !== undefined) {
        cancelAnimationFrame(disclosureFrame.current);
      }
      // Let ResizeObserver measure the expanded row before restoring end anchoring.
      disclosureFrame.current = requestAnimationFrame(() => {
        disclosureFrame.current = requestAnimationFrame(() => {
          disclosureFrame.current = undefined;
          setMeasuringDisclosure(false);
        });
      });
    }
  });

  useLayoutEffect(() => {
    const previous = previousList.current;
    previousList.current = { virtualized, firstId: itemIds[0] };
    const viewport = viewportRef.current;
    const lastPosition = position.current;
    if (
      viewport &&
      lastPosition &&
      !follow.current &&
      (virtualized !== previous.virtualized || previous.firstId !== itemIds[0]) &&
      !listRef.current?.contains(reading.current?.element ?? null)
    ) {
      const viewportShift =
        reading.current?.screenTop === undefined
          ? 0
          : viewportTop.current - viewport.getBoundingClientRect().top;
      savedPosition.current ??= {
        ...lastPosition,
        rowOffset:
          lastPosition.rowOffset + Math.max(viewportShift, -Math.max(0, lastPosition.rowOffset)),
      };
    }
    updateViewport();
  }, [itemIds, virtualized]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) {
      return;
    }
    const observer =
      typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(updateViewport);
    observer?.observe(viewport);
    observer?.observe(content);
    return () => observer?.disconnect();
  }, []);

  useLayoutEffect(
    () => () => {
      if (disclosureFrame.current !== undefined) {
        cancelAnimationFrame(disclosureFrame.current);
      }
    },
    [],
  );

  const restorePosition = (viewport: HTMLDivElement) => {
    const saved = savedPosition.current;
    if (!saved) {
      return;
    }
    const index = saved.rowId ? itemIds.indexOf(saved.rowId) : -1;
    const row = saved.rowId
      ? listRef.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(saved.rowId)}"]`)
      : undefined;
    if (!row && virtualized && index >= 0) {
      if (!restoring.current) {
        restoring.current = true;
        virtualizer.scrollToIndex(index, { align: 'start' });
      }
      return;
    }
    savedPosition.current = undefined;
    restoring.current = false;
    virtualizer.cancelScroll();
    const rowOffset = row ? Math.max(saved.rowOffset, 1 - row.getBoundingClientRect().height) : 0;
    writeTop(
      viewport,
      row
        ? viewport.scrollTop + readingPosition(viewport, row).rowOffset - rowOffset
        : saved.scrollTop,
    );
    recordPosition(viewport, row ?? undefined);
    updateViewport();
  };

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || itemIds.length === 0) {
      return;
    }
    restorePosition(viewport);
    const location = pending.current;
    if (location && (centerItem(location) || !itemIds.includes(location.id))) {
      pending.current = undefined;
    }
  });

  return {
    viewportRef,
    contentRef,
    bindList,
    virtualizer,
    scrolled,
    canJump,
    locatedId,
    scrollToItem,
    handleScroll,
    handleWheel,
    handleKeyDown,
    scrollToLatest,
    preservePosition,
  };
}

function nestedScrollerHandlesWheel(
  target: Element,
  viewport: HTMLElement,
  delta: number,
): boolean {
  for (let node: Element | null = target; node && node !== viewport; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') {
      continue;
    }
    const room =
      delta < 0 ? node.scrollTop : node.scrollHeight - node.clientHeight - node.scrollTop;
    if (
      room > 0 ||
      style.overscrollBehaviorY === 'contain' ||
      style.overscrollBehaviorY === 'none'
    ) {
      return true;
    }
  }
  return false;
}
