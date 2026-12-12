import { createContext, use } from 'react';

export const OwnerWindowContext = createContext<Window | null>(null);

export const useOwnerWindow = (): Window => use(OwnerWindowContext) ?? window;

export function eventDocument(event: Event): Document {
  const { target } = event;
  if (target === null) {
    return document;
  }
  if ('ownerDocument' in target) {
    return (target as Node).ownerDocument ?? (target as Document);
  }
  return 'document' in target ? (target as Window).document : document;
}

export function isElementOfAnyWindow(target: EventTarget | null): target is Element {
  return target !== null && 'nodeType' in target && target.nodeType === Node.ELEMENT_NODE;
}
