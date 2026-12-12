import { createContext, type RefCallback } from 'react';

export const MarkdownFindContext = createContext(false);

export function findRevealRef(onReveal: () => void): RefCallback<HTMLElement> {
  return (element: HTMLElement | null) => {
    if (!element) {
      return;
    }
    const handleBeforeMatch = () => {
      onReveal();
    };
    element.addEventListener('beforematch', handleBeforeMatch);
    return () => {
      element.removeEventListener('beforematch', handleBeforeMatch);
    };
  };
}
