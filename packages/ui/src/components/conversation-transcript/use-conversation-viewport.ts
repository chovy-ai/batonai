import { useVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import { type UIEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { measureRowHeight } from '../virtual-list/virtual-list-helpers';
import { findCenteredItem, type GetConversationItemAnchor } from './conversation-turn-position';

const endThreshold = 24;
const keepDisclosurePosition = () => false;

interface PendingLocation {
  id: string;
  focusItem: boolean;
}

function isAtEnd(viewport: HTMLElement) {
  return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= endThreshold;
}

export function useConversationViewport(
  itemIds: readonly string[],
  virtualized: boolean,
  estimateItemHeight: number,
  getItemAnchor?: GetConversationItemAnchor,
  initialScrollTop?: number,
) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const savedScroll = useRef(initialScrollTop);
  const follow = useRef(initialScrollTop === undefined);
  const locatedAt = useRef<number | undefined>(undefined);
  const pending = useRef<PendingLocation | undefined>(undefined);
  const disclosureFrame = useRef<number | undefined>(undefined);
  const [canJump, setCanJump] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [locatedId, setLocatedId] = useState<string>();
  const [measuringDisclosure, setMeasuringDisclosure] = useState(false);
  const previousVirtualized = useRef(virtualized);

  const getScrollElement = useMemo(() => () => viewportRef.current, []);
  const getItemKey = useMemo(() => (index: number) => itemIds[index] ?? index, [itemIds]);
  const estimateSize = useMemo(() => () => estimateItemHeight, [estimateItemHeight]);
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
        viewport.scrollTop = viewport.scrollHeight;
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
    anchorTo: measuringDisclosure ? 'start' : 'end',
    directDomUpdates: true,
    onChange: followMeasurement,
    scrollEndThreshold: endThreshold,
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

  const scrollToLatest = usePersistCallback(() => {
    follow.current = true;
    locatedAt.current = undefined;
    pending.current = undefined;
    setLocatedId(undefined);
    setCanJump(false);
    const viewport = viewportRef.current;
    if (viewport) {
      viewport.focus({ preventScroll: true });
      viewport.scrollTop = viewport.scrollHeight;
    }
  });
  const centerItem = usePersistCallback(({ id, focusItem }: PendingLocation) => {
    const viewport = viewportRef.current;
    const row = listRef.current?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
    if (!viewport || !row) {
      return false;
    }
    const anchorRect = (getItemAnchor?.(row) ?? row).getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    viewport.scrollTop +=
      anchorRect.top + anchorRect.height / 2 - viewportRect.top - viewportRect.height / 2;
    locatedAt.current = viewport.scrollTop;
    if (focusItem) {
      row.focus({ preventScroll: true });
    }
    return true;
  });
  const scrollToItem = usePersistCallback((id: string, focusItem: boolean = false) => {
    const index = itemIds.indexOf(id);
    if (index < 0) {
      return;
    }
    follow.current = false;
    setLocatedId(id);
    pending.current = undefined;
    const target = { id, focusItem };
    if (!centerItem(target) && virtualized) {
      pending.current = target;
      virtualizer.scrollToIndex(index, { align: 'center' });
    }
  });
  const handleScroll = usePersistCallback((event: UIEvent<HTMLDivElement>) => {
    const viewport = event.currentTarget;
    const atEnd = isAtEnd(viewport);
    setCanJump(!atEnd);
    setScrolled(viewport.scrollTop > 2);
    if (
      pending.current ||
      viewport.scrollTop === locatedAt.current ||
      disclosureFrame.current !== undefined
    ) {
      return;
    }
    locatedAt.current = undefined;
    follow.current = atEnd;
    setLocatedId(atEnd ? undefined : findCenteredItem(listRef.current, viewport, getItemAnchor));
  });
  const preservePosition = usePersistCallback((detachFromEnd: boolean) => {
    if (detachFromEnd) {
      follow.current = false;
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
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) {
      return;
    }
    const update = () => {
      if (follow.current && disclosureFrame.current === undefined) {
        viewport.scrollTop = viewport.scrollHeight;
      } else {
        const atEnd = isAtEnd(viewport);
        setCanJump(!atEnd);
        if (
          !pending.current &&
          locatedAt.current === undefined &&
          disclosureFrame.current === undefined
        ) {
          follow.current = atEnd;
        }
      }
    };
    if (savedScroll.current !== undefined) {
      viewport.scrollTop = savedScroll.current;
      savedScroll.current = undefined;
    }
    update();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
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

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (follow.current && viewport && itemIds.length > 0) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [itemIds]);

  useLayoutEffect(() => {
    if (virtualized !== previousVirtualized.current) {
      previousVirtualized.current = virtualized;
      if (!follow.current && locatedId) {
        scrollToItem(locatedId, false);
      }
    }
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
    scrollToLatest,
    preservePosition,
  };
}
