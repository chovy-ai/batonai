export type GetConversationItemAnchor = (row: HTMLElement) => Element | null;

export interface ConversationViewportPosition {
  readonly rowId?: string;
  /** Distance from the viewport's top edge to the start of this row. */
  readonly rowOffset: number;
  readonly scrollTop: number;
}

interface ReadingAnchor {
  readonly row: HTMLElement;
  readonly element: Element;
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
  const screenTop = element.getBoundingClientRect().top;
  return {
    row,
    element,
    offset: screenTop - top,
    screenTop: keepScreenPosition ? screenTop : undefined,
  };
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
