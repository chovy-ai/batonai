import { useEffect, useRef } from 'react';

export function stopCmdkActionKeyEvent(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === 'Home' || event.key === 'End') {
    event.stopPropagation();
  }
}

export function useIsolateCmdkActionKeys(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) {
      return;
    }
    const element = ref.current;
    if (!element) {
      return;
    }
    element.addEventListener('keydown', stopCmdkActionKeyEvent);
    return () => element.removeEventListener('keydown', stopCmdkActionKeyEvent);
  }, [active]);
  return ref;
}
