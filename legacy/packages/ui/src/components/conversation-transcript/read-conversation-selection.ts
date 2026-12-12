const messageSelector = '[data-slot="conversation-message"]';
const sourceSelector = '[data-conversation-quote-source]';
const nonBody =
  'button, [role="button"], [contenteditable], [inert], header, [data-slot="conversation-message-footer"]';

export function readConversationSelection(root: HTMLElement, selection: Selection | null) {
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) {
    return undefined;
  }
  const range = selection.getRangeAt(0);
  const start =
    range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
  const end =
    range.endContainer instanceof Element ? range.endContainer : range.endContainer.parentElement;
  const message = start?.closest(messageSelector);
  if (
    !start ||
    !end ||
    !message ||
    message !== end.closest(messageSelector) ||
    !root.contains(message) ||
    start.closest(nonBody) ||
    end.closest(nonBody)
  ) {
    return undefined;
  }
  const source = start.closest<HTMLElement>(sourceSelector);
  return { range, contextElement: message, source: source?.contains(end) ? source : undefined };
}
