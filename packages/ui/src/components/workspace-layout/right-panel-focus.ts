import type { RightPanelSurfaceTab } from './right-panel-types';

export function returnPanelFocus(host: HTMLElement, origin: HTMLElement | null): boolean {
  const { ownerDocument } = host;
  if (origin?.isConnected && !host.contains(origin)) {
    origin.focus({ preventScroll: true });
    if (ownerDocument.activeElement === origin) {
      return true;
    }
  }
  const toggle = ownerDocument.querySelector<HTMLElement>('[data-right-panel-toggle]');
  if (toggle && !host.contains(toggle)) {
    toggle.focus({ preventScroll: true });
    return ownerDocument.activeElement === toggle;
  }
  return false;
}

export function computeShiftSelection(
  surfaces: readonly RightPanelSurfaceTab[],
  anchorId: string | null,
  targetId: string,
): string[] {
  if (anchorId && targetId === anchorId) {
    return [];
  }
  const targetIndex = surfaces.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) {
    return [];
  }
  const anchorIndex = anchorId ? surfaces.findIndex((item) => item.id === anchorId) : targetIndex;
  if (anchorIndex < 0) {
    return [targetId];
  }
  const start = Math.min(anchorIndex, targetIndex);
  const end = Math.max(anchorIndex, targetIndex);
  return surfaces.slice(start, end + 1).map((item) => item.id);
}
