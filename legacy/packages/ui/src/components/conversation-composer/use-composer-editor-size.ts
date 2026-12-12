import { type RefObject, useLayoutEffect, useState } from 'react';

/** The v6 height ladder grows by content lines and then scrolls at the 204px cap. */
export function useComposerEditorSize(
  fieldRef: RefObject<HTMLDivElement | null>,
  prefixRef: RefObject<HTMLSpanElement | null>,
  compact: boolean,
  prefixed: boolean,
) {
  const [capped, setCapped] = useState(false);
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) {
      return;
    }
    const resize = () => {
      if (prefixed && prefixRef.current) {
        field.parentElement?.style.setProperty(
          '--baton-composer-prefix-indent',
          `${prefixRef.current.getBoundingClientRect().width + 6}px`,
        );
      }
      const lineHeight = Number.parseFloat(getComputedStyle(field).lineHeight);
      const contentHeight = Array.from(field.children).reduce(
        (sum, child) => sum + child.getBoundingClientRect().height,
        0,
      );
      const lines = Math.max(1, Math.round(contentHeight / lineHeight));
      const height = lines <= 2 ? 52 : lines <= 4 ? 52 + (lines - 2) * 23 : 98 + (lines - 4) * 26;
      setCapped(!compact && height >= 204);
      field.style.height = `${compact ? Math.min(204, Math.max(30, lines * lineHeight)) : Math.min(204, Math.max(52, height))}px`;
    };
    const observer = new ResizeObserver(resize);
    const observe = () => {
      observer.disconnect();
      observer.observe(field);
      for (const child of field.children) {
        observer.observe(child);
      }
      if (prefixRef.current) {
        observer.observe(prefixRef.current);
      }
      resize();
    };
    const mutation = new MutationObserver(observe);
    mutation.observe(field, { childList: true, subtree: true, characterData: true });
    observe();
    return () => {
      observer.disconnect();
      mutation.disconnect();
    };
  }, [fieldRef, prefixRef, compact, prefixed]);
  return capped;
}
