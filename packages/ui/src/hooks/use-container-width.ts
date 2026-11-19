import { type RefObject, useEffect, useState } from 'react';

/**
 * Tracks a container element's inline width via ResizeObserver.
 * Falls back to `defaultWidth` before measurement or when ResizeObserver is unavailable.
 */
export function useContainerWidth(ref: RefObject<HTMLElement | null>, defaultWidth = 1280): number {
  const [width, setWidth] = useState(defaultWidth);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const measure = (nextWidth: number) => {
      if (nextWidth > 0) {
        setWidth((previous) => (Math.abs(previous - nextWidth) < 1 ? previous : nextWidth));
      }
    };

    const initial = element.getBoundingClientRect().width || element.clientWidth;
    if (initial > 0) {
      measure(initial);
    }

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        measure(entry.contentRect.width);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}
