import { type RefObject, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';

export function useInspectorFocus(container: RefObject<HTMLDivElement | null>) {
  const opener = useRef<HTMLElement | null>(null);
  const onOpenAutoFocus = usePersistCallback(() => {
    const active = container.current?.ownerDocument.activeElement;
    const body = container.current?.ownerDocument.body;
    opener.current = active instanceof HTMLElement && active !== body ? active : null;
  });

  const onCloseAutoFocus = usePersistCallback((event: Event) => {
    const previous = opener.current;
    opener.current = null;
    const element = container.current;
    if (
      !element?.isConnected ||
      element.ownerDocument.activeElement !== element.ownerDocument.body
    ) {
      return;
    }

    event.preventDefault();
    (previous?.isConnected ? previous : element).focus({ preventScroll: true });
  });

  return { onOpenAutoFocus, onCloseAutoFocus };
}
