export type GetConversationItemAnchor = (row: HTMLElement) => Element | null;
export type GetConversationLocation = (row: HTMLElement) => Element | Range | null;

export interface ConversationViewportPosition {
  readonly rowId?: string;
  /** Distance from the viewport's top edge to the start of this row. */
  readonly rowOffset: number;
  readonly scrollTop: number;
}

interface ReadingAnchor {
  readonly row: HTMLElement;
  readonly element: Element;
  readonly text?: Range;
  readonly offset: number;
  readonly screenTop?: number;
}

export function findReadingAnchor(
  list: HTMLOListElement | null,
  top: number,
  target?: Element,
  keepScreenPosition = false,
): ReadingAnchor | undefined {
  // Ignore the sliver of the preceding row visible under the viewport fade.
  const readingLine = top + 12;
  const row =
    target?.closest<HTMLElement>('[data-item-id]') ??
    Array.from(list?.children ?? []).find(
      (child): child is HTMLElement => child.getBoundingClientRect().bottom > readingLine,
    );
  if (!row || row.parentElement !== list) {
    return undefined;
  }
  const element = target ?? findReadingBlock(row, readingLine);
  const rect = element.getBoundingClientRect();
  const point =
    !target && rect.top < readingLine && rect.bottom > readingLine
      ? textAtReadingLine(element, rect, readingLine)
      : undefined;
  const screenTop = point?.getBoundingClientRect().top ?? rect.top;
  return {
    row,
    element,
    text: point,
    offset: screenTop - top,
    screenTop: keepScreenPosition ? screenTop : undefined,
  };
}

function textAtReadingLine(element: Element, bounds: DOMRect, y: number): Range | undefined {
  const range = element.ownerDocument.caretRangeFromPoint?.(
    bounds.left + Math.min(16, bounds.width / 2),
    y,
  );
  if (
    range &&
    range.startContainer.nodeType === Node.TEXT_NODE &&
    element.contains(range.startContainer) &&
    range.getBoundingClientRect().height > 0
  ) {
    return range;
  }
}

export function readingAnchorTop(anchor: ReadingAnchor): number {
  if (anchor.text && anchor.element.contains(anchor.text.startContainer)) {
    const box = anchor.text.getBoundingClientRect();
    if (box.height > 0) {
      return box.top;
    }
  }
  return anchor.element.getBoundingClientRect().top;
}

export function resolveReadingAnchor(
  list: HTMLOListElement | null,
  anchor: ReadingAnchor | undefined,
): ReadingAnchor | undefined {
  if (!anchor || !list?.contains(anchor.row)) {
    return undefined;
  }
  if (anchor.row.contains(anchor.element)) {
    return anchor;
  }
  // A streamed status change can move an activity into a group and remount its trigger.
  const id = anchor.element.getAttribute('data-conversation-anchor');
  const element = id && anchor.row.querySelector(`[data-conversation-anchor="${CSS.escape(id)}"]`);
  return element && !element.closest('[inert]') ? { ...anchor, element } : undefined;
}

function findReadingBlock(row: HTMLElement, top: number): Element {
  const blocks = row.querySelectorAll(
    '[data-conversation-anchor], [data-slot="conversation-markdown"] :is(p,h1,h2,h3,h4,h5,h6,pre,table), button[aria-expanded]',
  );
  for (const block of blocks) {
    const rect = block.getBoundingClientRect();
    if (rect.bottom > top && rect.height > 0 && !block.closest('[inert]')) {
      return block;
    }
  }
  return row.firstElementChild ?? row;
}

export function readingPosition(
  viewport: HTMLElement,
  row?: HTMLElement,
): ConversationViewportPosition {
  return {
    rowId: row?.dataset.itemId,
    rowOffset: row ? row.getBoundingClientRect().top - viewport.getBoundingClientRect().top : 0,
    scrollTop: viewport.scrollTop,
  };
}

export function findCenteredItem(
  list: HTMLOListElement | null,
  viewport: HTMLElement,
  getAnchor?: GetConversationItemAnchor,
): string | undefined {
  const bounds = viewport.getBoundingClientRect();
  const center = bounds.top + bounds.height / 2;
  let closestId: string | undefined;
  let closestDistance = Infinity;
  for (const row of list?.querySelectorAll<HTMLElement>(':scope > [data-item-id]') ?? []) {
    const anchor = getAnchor ? getAnchor(row) : row;
    if (!anchor) {
      continue;
    }
    const rect = anchor.getBoundingClientRect();
    const distance = Math.abs(rect.top + rect.height / 2 - center);
    if (distance < closestDistance) {
      closestDistance = distance;
      closestId = row.dataset.itemId;
    }
  }
  return closestId;
}
