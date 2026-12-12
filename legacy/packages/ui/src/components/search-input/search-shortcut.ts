export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function isInteractiveVisible(
  element: HTMLElement,
  options?: { readonly ignoreModalBackground?: boolean },
): boolean {
  const hidden = options?.ignoreModalBackground
    ? '[hidden], [inert], [aria-hidden="true"]:not([data-aria-hidden])'
    : '[hidden], [inert], [aria-hidden="true"]';
  if (!element.isConnected || element.closest(hidden)) {
    return false;
  }
  let current: HTMLElement | null = element;
  while (current) {
    const style = getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
    current = current.parentElement;
  }
  return true;
}
