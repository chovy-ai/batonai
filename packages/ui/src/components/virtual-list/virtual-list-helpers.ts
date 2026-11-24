import { defaultRangeExtractor, type Range, type Rect } from '@tanstack/react-virtual';
import type { Key } from 'react';

export const defaultRowHeight = 36;
export const defaultEstimateSize = () => defaultRowHeight;
export const defaultGetItemKey = (index: number): Key => index;

export function rangeWithActiveItem(range: Range, activeIndex: number): number[] {
  const indices = defaultRangeExtractor(range);
  if (activeIndex >= 0 && !indices.includes(activeIndex)) {
    indices.push(activeIndex);
    indices.sort((a, b) => a - b);
  }
  return indices;
}

export interface VirtualListScrollOptions {
  align?: 'auto' | 'start' | 'center' | 'end';
  behavior?: 'auto' | 'smooth';
}

export function measureRowHeight(
  element: Element,
  _entry: ResizeObserverEntry | undefined,
  instance: { options: { estimateSize: (index: number) => number } },
): number {
  const height = element.getBoundingClientRect().height;
  if (height > 0) {
    return height;
  }
  const index = Number(element.getAttribute('data-index'));
  return instance.options.estimateSize(Number.isNaN(index) ? 0 : index);
}

export function observeScrollRect(
  instance: { scrollElement: HTMLElement | null },
  cb: (rect: Rect) => void,
) {
  const element = instance.scrollElement;
  if (!element) {
    return;
  }

  const report = (rect: Rect) => {
    if (rect.height > 0) {
      cb(rect);
    }
  };

  const initial = element.getBoundingClientRect();
  report({ width: initial.width, height: initial.height });

  if (typeof ResizeObserver === 'undefined') {
    return;
  }

  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      report({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    }
  });
  observer.observe(element);
  return () => observer.disconnect();
}

export function resolveScrollBehavior(
  behavior?: VirtualListScrollOptions['behavior'],
): VirtualListScrollOptions['behavior'] {
  if (
    behavior === 'smooth' &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return behavior;
}
