import { type RefObject, useEffect, useState } from 'react';

const DEFAULT_FOLD_THRESHOLD_REM = 22;

function remToPx(rem: number): number {
  if (typeof window === 'undefined') {
    return rem * 16;
  }
  const fontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return rem * (Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 16);
}

/**
 * Measures an element's content height with ResizeObserver and reports whether it exceeds
 * the fold threshold (default 22rem = 2x the 11rem max-h-44 collapsed height).
 */
export function useTallEnoughToFold(
  ref: RefObject<HTMLElement | null>,
  thresholdRem = DEFAULT_FOLD_THRESHOLD_REM,
): boolean {
  const [tallEnough, setTallEnough] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }

    const measure = () => {
      const height = Math.max(element.scrollHeight, element.getBoundingClientRect().height);
      const next = height >= remToPx(thresholdRem);
      setTallEnough((prev) => (prev === next ? prev : next));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, thresholdRem]);

  return tallEnough;
}
