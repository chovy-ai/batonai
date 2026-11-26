import { memo, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { stopCmdkActionKeyEvent } from './command-key-guard';
import type { CommandOption } from './command-types';

interface TrailingItemLayout {
  readonly top: number;
  readonly left: number;
  readonly height: number;
  readonly active: boolean;
}

export interface CommandTrailingLayerProps {
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly items: readonly CommandOption[];
}

function offsetWithin(
  element: HTMLElement,
  ancestor: HTMLElement,
): { top: number; left: number; height: number } {
  let top = 0;
  let left = 0;
  let current: HTMLElement | null = element;
  while (current && current !== ancestor) {
    top += current.offsetTop;
    left += current.offsetLeft;
    const parent: Element | null = current.offsetParent;
    if (!(parent instanceof HTMLElement)) {
      break;
    }
    if (parent !== ancestor) {
      top += parent.clientTop;
      left += parent.clientLeft;
    }
    current = parent;
  }
  return { top, left, height: element.offsetHeight };
}

function syncAnchorWidths(list: HTMLElement, layer: HTMLElement | null): void {
  if (!layer) {
    return;
  }
  const slotWidths = new Map<string, number>();
  for (const slot of layer.querySelectorAll<HTMLElement>('[data-slot="command-trailing-item"]')) {
    const value = slot.dataset.optionValue;
    if (value && slot.offsetWidth > 0) {
      slotWidths.set(value, slot.offsetWidth);
    }
  }
  if (slotWidths.size === 0) {
    return;
  }
  for (const anchor of list.querySelectorAll<HTMLElement>(
    '[data-slot="command-trailing-anchor"]',
  )) {
    const value = anchor.dataset.optionValue;
    const width = value ? slotWidths.get(value) : undefined;
    if (width !== undefined && anchor.offsetWidth !== width) {
      anchor.style.width = `${width}px`;
    }
  }
}

function measureTrailingLayouts(
  viewport: HTMLElement,
  list: HTMLElement,
  layer: HTMLElement | null,
): ReadonlyMap<string, TrailingItemLayout> {
  syncAnchorWidths(list, layer);
  const next = new Map<string, TrailingItemLayout>();
  for (const anchor of list.querySelectorAll<HTMLElement>(
    '[data-slot="command-trailing-anchor"]',
  )) {
    const value = anchor.dataset.optionValue;
    if (!value) {
      continue;
    }
    const rect = offsetWithin(anchor, viewport);
    const itemElement = anchor.closest<HTMLElement>('[cmdk-item]');
    next.set(value, {
      top: rect.top,
      left: rect.left,
      height: rect.height,
      active: itemElement?.getAttribute('data-selected') === 'true',
    });
  }
  return next;
}

function layoutsEqual(
  prev: ReadonlyMap<string, TrailingItemLayout>,
  next: ReadonlyMap<string, TrailingItemLayout>,
): boolean {
  if (prev.size !== next.size) {
    return false;
  }
  for (const [key, nextItem] of next) {
    const prevItem = prev.get(key);
    if (
      !prevItem ||
      prevItem.top !== nextItem.top ||
      prevItem.left !== nextItem.left ||
      prevItem.height !== nextItem.height ||
      prevItem.active !== nextItem.active
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Renders interactive option trailing actions in a sibling layer outside cmdk's
 * role="listbox" and role="option" elements, keeping each control aligned with its row.
 */
export const CommandTrailingLayer = memo(function CommandTrailingLayer({
  listRef,
  items,
}: CommandTrailingLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const [layouts, setLayouts] = useState<ReadonlyMap<string, TrailingItemLayout>>(() => new Map());

  const syncLayouts = usePersistCallback(() => {
    const layer = layerRef.current;
    const viewport = layer?.parentElement;
    const list = listRef.current;
    if (!viewport || !list) {
      return;
    }
    const next = measureTrailingLayouts(viewport, list, layer);
    setLayouts((prev) => (layoutsEqual(prev, next) ? prev : next));
  });

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const viewport = layer?.parentElement;
    const list = listRef.current;
    if (!layer || !viewport || !list) {
      return;
    }
    syncLayouts();
    layer.addEventListener('keydown', stopCmdkActionKeyEvent);
    const mutationObserver = new MutationObserver(syncLayouts);
    mutationObserver.observe(list, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'data-selected'],
    });
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncLayouts) : null;
    resizeObserver?.observe(viewport);
    resizeObserver?.observe(list);
    return () => {
      layer.removeEventListener('keydown', stopCmdkActionKeyEvent);
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
    };
  }, [listRef]);

  useLayoutEffect(() => {
    void items;
    void layouts.size;
    syncLayouts();
  }, [items, layouts.size]);

  return (
    <div
      ref={layerRef}
      data-slot="command-trailing-layer"
      className="pointer-events-none absolute inset-0"
    >
      {items.map((item) => {
        const layout = layouts.get(item.value);
        if (!layout) {
          return null;
        }
        return (
          <div
            key={item.value}
            data-slot="command-trailing-item"
            data-option-value={item.value}
            data-selected={layout.active ? 'true' : undefined}
            className="group/command-item pointer-events-auto absolute flex items-center justify-center"
            style={{
              top: layout.top,
              left: layout.left,
              height: layout.height || undefined,
            }}
          >
            {item.trailing}
          </div>
        );
      })}
    </div>
  );
});
