import { type PointerEvent as ReactPointerEvent, useLayoutEffect, useRef, useState } from 'react';
import { usePersistCallback } from './use-persist-callback';
import { useResizeDrag } from './use-resize-drag';

export const RIGHT_PANEL_WIDTH_VAR = '--baton-right-panel-width';
const DEFAULT_MIN_WIDTH = 360;
const DEFAULT_SIBLING_MIN_WIDTH = 360;
const DEFAULT_MAX_VIEWPORT_FRACTION = 0.7;

export interface PanelInlineSizeOptions {
  readonly width: number;
  readonly minWidth?: number;
  readonly maxWidth?: number;
  readonly siblingMinWidth?: number;
  readonly maxViewportFraction?: number;
  readonly enabled?: boolean;
  readonly onWidthCommit: (width: number) => void;
}

export interface PanelResizeHandlers {
  readonly ref: (node: HTMLElement | null) => (() => void) | undefined;
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void;
}

export interface PanelInlineSizeResult {
  readonly width: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly handlers: PanelResizeHandlers;
  readonly observeRow: (host: HTMLElement) => () => void;
}

function computeMaxWidth(
  minWidth: number,
  viewportWidth: number,
  maxViewportFraction: number,
  siblingMinWidth: number,
  containerWidth?: number,
  explicitMax?: number,
): number {
  const fractionCap = Math.floor(viewportWidth * maxViewportFraction);
  const containerCap =
    containerWidth === undefined
      ? Number.POSITIVE_INFINITY
      : Math.floor(containerWidth) - siblingMinWidth;
  const ceiling =
    explicitMax === undefined
      ? Math.min(fractionCap, containerCap)
      : Math.min(explicitMax, fractionCap, containerCap);
  return Math.max(minWidth, ceiling);
}

export function usePanelInlineSize(options: PanelInlineSizeOptions): PanelInlineSizeResult {
  const {
    width,
    minWidth = DEFAULT_MIN_WIDTH,
    maxWidth: explicitMax,
    siblingMinWidth = DEFAULT_SIBLING_MIN_WIDTH,
    maxViewportFraction = DEFAULT_MAX_VIEWPORT_FRACTION,
    enabled = true,
    onWidthCommit,
  } = options;

  const [dynamicMaxWidth, setDynamicMaxWidth] = useState(() =>
    computeMaxWidth(
      minWidth,
      typeof window === 'undefined' ? 1440 : window.innerWidth,
      maxViewportFraction,
      siblingMinWidth,
      undefined,
      explicitMax,
    ),
  );
  const hostRef = useRef<HTMLElement | null>(null);

  const clampedWidth = Math.max(minWidth, Math.min(dynamicMaxWidth, Math.round(width)));

  const startResize = usePersistCallback((event: ReactPointerEvent<HTMLElement>) => {
    const host = hostRef.current ?? event.currentTarget.parentElement;
    if (!host) {
      return null;
    }
    const startWidth = clampedWidth;
    host.style.setProperty('transition-property', 'none');
    return {
      width: startWidth,
      edge: 'left' as const,
      bounds: { min: minWidth, max: dynamicMaxWidth },
      resize(nextWidth: number) {
        const nextPx = Math.round(nextWidth);
        host.style.setProperty(RIGHT_PANEL_WIDTH_VAR, `${nextPx}px`);
        return nextPx;
      },
      finish(finalWidth: number, moved: boolean) {
        if (moved) {
          onWidthCommit(Math.round(finalWidth));
        } else {
          host.style.setProperty(RIGHT_PANEL_WIDTH_VAR, `${startWidth}px`);
        }
      },
      cleanup(committed: boolean) {
        host.style.removeProperty('transition-property');
        if (!committed) {
          host.style.setProperty(RIGHT_PANEL_WIDTH_VAR, `${startWidth}px`);
        }
      },
    };
  });

  const drag = useResizeDrag<HTMLElement>(startResize);
  const { refresh } = drag;

  useLayoutEffect(() => {
    refresh({ min: minWidth, max: dynamicMaxWidth });
  }, [refresh, minWidth, dynamicMaxWidth]);

  const observeRow = usePersistCallback((host: HTMLElement) => {
    hostRef.current = host;
    const row = enabled ? host.parentElement : null;
    const measure = () => {
      const viewportWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
      const nextMax = computeMaxWidth(
        minWidth,
        viewportWidth,
        maxViewportFraction,
        siblingMinWidth,
        row ? row.clientWidth : undefined,
        explicitMax,
      );
      setDynamicMaxWidth((prev) => (prev === nextMax ? prev : nextMax));
    };
    measure();

    let frame = 0;
    const scheduleMeasure = () => {
      if (frame !== 0 || typeof window === 'undefined') {
        return;
      }
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', scheduleMeasure);
    }
    let observer: ResizeObserver | undefined;
    if (row && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleMeasure);
      observer.observe(row);
    }

    return () => {
      hostRef.current = null;
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', scheduleMeasure);
        if (frame !== 0) {
          window.cancelAnimationFrame(frame);
        }
      }
      observer?.disconnect();
    };
  });

  return {
    width: clampedWidth,
    minWidth,
    maxWidth: dynamicMaxWidth,
    handlers: {
      ref: drag.ref,
      onPointerDown: drag.onPointerDown,
      onPointerMove: drag.onPointerMove,
      onPointerUp: drag.onPointerUp,
      onPointerCancel: drag.onPointerCancel,
      onLostPointerCapture: drag.onLostPointerCapture,
    },
    observeRow,
  };
}
