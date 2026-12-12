import {
  type IHostWebPreviewService,
  type PreviewContent,
  webPreviewAddress,
} from '@batonai/infra/host-web-preview';
import { usePersistCallback } from '@batonai/ui';
import { type RefObject, useEffect, useMemo, useState } from 'react';

const POPUP_SELECTOR = '[data-slot$="-popup"][data-open]';

export function readPreviewSlotArea(slot: HTMLElement | null) {
  if (!slot) {
    return null;
  }
  const rect = slot.getBoundingClientRect();
  const width = Math.floor(rect.width);
  const height = Math.floor(rect.height);
  if (width <= 0 || height <= 0) {
    return null;
  }
  return { x: Math.round(rect.left), y: Math.round(rect.top), width, height };
}

export function normalizeWebPreviewUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }
  return (webPreviewAddress(trimmed) ?? webPreviewAddress(`http://${trimmed}`))?.toString();
}

export function useWebPreviewController(options: {
  readonly webPreview: IHostWebPreviewService;
  readonly viewId: string;
  readonly active: boolean;
  readonly url: string;
  readonly embeddedContent?: PreviewContent;
  readonly slotRef: RefObject<HTMLDivElement | null>;
}) {
  const { webPreview, viewId, active, url, embeddedContent, slotRef } = options;
  const [overlayOpen, setOverlayOpen] = useState(false);

  const previewContent = useMemo<PreviewContent | undefined>(() => {
    if (embeddedContent) {
      return embeddedContent;
    }
    const valid = url ? webPreviewAddress(url) : undefined;
    return valid ? { kind: 'web', value: valid.toString() } : undefined;
  }, [embeddedContent, url]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
      return;
    }
    const check = () => setOverlayOpen(Boolean(document.querySelector(POPUP_SELECTOR)));
    check();
    const observerInst = new MutationObserver(check);
    observerInst.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-open'],
    });
    return () => observerInst.disconnect();
  }, []);

  useEffect(() => {
    const slot = slotRef.current;
    if (!previewContent || !active || overlayOpen) {
      void webPreview.updateWebPreview({ action: 'hide', id: viewId }).catch(() => undefined);
      return;
    }
    let frame = 0;
    let shown = false;
    const sync = (forceShow: boolean) => {
      const area = readPreviewSlotArea(slot);
      if (!area) {
        return;
      }
      const cmd =
        !shown || forceShow
          ? { action: 'show' as const, id: viewId, content: previewContent, area }
          : { action: 'layout' as const, id: viewId, area };
      shown = true;
      void webPreview.updateWebPreview(cmd).catch(() => undefined);
    };
    const schedule = () => {
      if (frame === 0) {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          sync(false);
        });
      }
    };
    sync(true);
    window.addEventListener('resize', schedule);
    const ro =
      slot && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : undefined;
    if (slot) {
      ro?.observe(slot);
    }
    return () => {
      window.removeEventListener('resize', schedule);
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
      ro?.disconnect();
    };
  }, [active, overlayOpen, previewContent, slotRef, viewId, webPreview]);

  useEffect(
    () => () => {
      void webPreview.updateWebPreview({ action: 'close', id: viewId }).catch(() => undefined);
    },
    [viewId, webPreview],
  );

  const reload = usePersistCallback(() => {
    const area = readPreviewSlotArea(slotRef.current);
    if (previewContent && active && !overlayOpen && area) {
      void webPreview
        .updateWebPreview({ action: 'show', id: viewId, content: previewContent, area })
        .catch(() => undefined);
    }
  });

  return { previewContent, reload };
}
