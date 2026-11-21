export type GetConversationItemAnchor = (row: HTMLElement) => Element | null;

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
