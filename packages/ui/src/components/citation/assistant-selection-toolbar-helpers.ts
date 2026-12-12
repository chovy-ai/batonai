import type { AssistantCitation, AssistantCitationSourceAnchor } from './assistant-citation-types';
import { captureAssistantTextSelection, isRectVisibleInBounds } from './assistant-text-selection';

export interface PendingSelection {
  readonly citation: AssistantCitation;
  readonly position: { readonly x: number; readonly y: number };
  readonly sourceAnchor: AssistantCitationSourceAnchor;
}

export function evaluatePendingSelection(viewport: HTMLElement): PendingSelection | null {
  const captured = captureAssistantTextSelection(viewport, window.getSelection());
  const messageId = captured?.source.dataset.assistantCitationSource;
  if (!captured || !messageId) {
    return null;
  }
  const rect = captured.range.getBoundingClientRect();
  const viewportRect = viewport.getBoundingClientRect();
  if (!isRectVisibleInBounds(rect, [viewportRect])) {
    return null;
  }
  const rects = captured.range.getClientRects();
  const lastRect = rects.item(rects.length - 1) ?? rect;
  return {
    sourceAnchor: { source: captured.source, range: captured.range, viewport },
    citation: {
      id: `cite-${messageId}-${captured.selector.start}-${captured.selector.end}`,
      messageId,
      ...captured.selector,
    },
    position: {
      x: Math.min(lastRect.right, viewportRect.right - 12),
      y: Math.min(lastRect.bottom + 8, viewportRect.bottom - 12),
    },
  };
}

export function shouldFocusToolbarOnTab(
  event: globalThis.KeyboardEvent,
  toolbar: HTMLButtonElement | null,
): toolbar is HTMLButtonElement {
  return Boolean(
    toolbar &&
      !toolbar.disabled &&
      event.key === 'Tab' &&
      !event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.isComposing &&
      !toolbar.contains(event.target as Node),
  );
}
