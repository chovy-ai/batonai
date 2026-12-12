import { useSyncExternalStore } from 'react';

const MACOS_TITLEBAR_HEIGHT = 52;

interface WindowControlsOverlayLike {
  readonly visible: boolean;
  getTitlebarAreaRect(): DOMRect;
  addEventListener(type: 'geometrychange', listener: EventListener): void;
  removeEventListener(type: 'geometrychange', listener: EventListener): void;
}

interface NavigatorWithWindowControlsOverlay extends Navigator {
  readonly windowControlsOverlay?: WindowControlsOverlayLike;
}

function getWindowControlsOverlay(): WindowControlsOverlayLike | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  return (navigator as NavigatorWithWindowControlsOverlay).windowControlsOverlay ?? null;
}

function isMacPlatform(platform: string): boolean {
  return /mac/i.test(platform);
}

function subscribeTitlebarArea(listener: () => void): () => void {
  const overlay = getWindowControlsOverlay();
  overlay?.addEventListener('geometrychange', listener);
  return () => {
    overlay?.removeEventListener('geometrychange', listener);
  };
}

function getNativeTitlebarHeight(): number {
  if (typeof navigator !== 'undefined' && isMacPlatform(navigator.platform)) {
    return MACOS_TITLEBAR_HEIGHT;
  }
  const overlay = getWindowControlsOverlay();
  return overlay?.visible ? overlay.getTitlebarAreaRect().bottom : 0;
}

export function useNativeTitlebarHeight(): number {
  return useSyncExternalStore(subscribeTitlebarArea, getNativeTitlebarHeight, () => 0);
}
