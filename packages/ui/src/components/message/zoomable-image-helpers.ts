import type { Ref } from 'react';

export interface ZoomableImageHandle {
  readonly pan: (key: string) => boolean;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly reset: () => void;
}

export interface ZoomableImageProps {
  readonly src: string;
  readonly alt: string;
  readonly onZoomChange?: (zoom: number) => void;
  readonly onError?: () => void;
  readonly ref?: Ref<ZoomableImageHandle>;
}

const PAN_DELTAS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-40, 0],
  ArrowRight: [40, 0],
  ArrowUp: [0, -40],
  ArrowDown: [0, 40],
};

export function panZoomViewport(viewport: HTMLElement | null, zoom: number, key: string): boolean {
  if (!viewport || zoom <= 1) {
    return false;
  }
  const delta = PAN_DELTAS[key];
  if (!delta) {
    return false;
  }
  if (delta[0] !== 0 && viewport.scrollWidth <= viewport.offsetWidth) {
    return false;
  }
  viewport.scrollLeft += delta[0];
  viewport.scrollTop += delta[1];
  return true;
}

export function computeZoomDisplaySize(
  naturalSize: { readonly width: number; readonly height: number },
  zoom: number,
): { readonly width: number; readonly height: number } | undefined {
  if (naturalSize.width <= 0 || naturalSize.height <= 0) {
    return undefined;
  }
  const maxW = typeof window !== 'undefined' ? window.innerWidth * 0.88 : 960;
  const maxH = typeof window !== 'undefined' ? Math.max(240, window.innerHeight - 160) : 640;
  const fit = Math.min(1, maxW / naturalSize.width, maxH / naturalSize.height);
  return {
    width: Math.round(naturalSize.width * fit * zoom),
    height: Math.round(naturalSize.height * fit * zoom),
  };
}
