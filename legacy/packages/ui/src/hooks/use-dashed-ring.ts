import { useLayoutEffect, useRef } from 'react';

type DashedRingVariant = 'queued' | 'editing' | 'wake' | 'badge';

function readDash(style: CSSStyleDeclaration, variant: DashedRingVariant) {
  const token = (name: string) => Number.parseFloat(style.getPropertyValue(name));
  const badge = variant === 'badge';
  return {
    ring: token(
      badge
        ? '--baton-badge-mask-outset'
        : variant === 'editing'
          ? '--baton-queue-edit-ring-width'
          : '--baton-queue-ring-width',
    ),
    radius: badge ? Number.parseFloat(style.borderTopLeftRadius) : token('--baton-radius-queue'),
    dash: token(badge ? '--baton-badge-dash-length' : '--baton-queue-dash-length'),
    gap: token(badge ? '--baton-badge-dash-gap' : '--baton-queue-dash-gap'),
    mask: badge ? '--baton-badge-ring-mask' : '--baton-queue-ring-mask',
  };
}

/** Masks a shadow with continuous dashes around its rounded rectangle, in native CSS pixels. */
export function useDashedRing<T extends HTMLElement = HTMLDivElement>(
  variant: DashedRingVariant | undefined,
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || !variant) {
      return;
    }
    const update = () => {
      // Overlay transforms affect getBoundingClientRect without triggering ResizeObserver.
      // Read the layout box so a mask made during scale-in stays correct after the motion.
      const style = getComputedStyle(node);
      const width = Number.parseFloat(style.width);
      const height = Number.parseFloat(style.height);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return;
      }
      const { ring, radius, dash, gap, mask } = readDash(style, variant);
      // The mask extends around the shadow, so its outer half remains visible at the bottom.
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + ring * 2}" height="${height + ring * 2}" viewBox="0 0 ${width + ring * 2} ${height + ring * 2}"><rect x="${ring}" y="${ring}" width="${width}" height="${height}" rx="${radius}" fill="none" stroke="white" stroke-width="${ring * 6}" stroke-dasharray="${dash} ${gap}"/></svg>`;
      node.style.setProperty(mask, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [variant]);
  return ref;
}
