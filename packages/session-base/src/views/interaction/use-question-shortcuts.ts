import { usePersistCallback } from '@batonai/ui';
import { type KeyboardEvent as ReactKeyboardEvent, useEffect } from 'react';

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
  );
}

export function useQuestionShortcuts(
  enabled: boolean,
  disabled: boolean,
  labels: readonly string[],
  select: (value: string) => void,
  confirm?: () => void,
) {
  const handle = usePersistCallback((event: KeyboardEvent) => {
    if (
      !enabled ||
      disabled ||
      event.defaultPrevented ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      isTypingTarget(event.target)
    ) {
      return;
    }
    if (event.key === 'Enter' && confirm) {
      event.preventDefault();
      confirm();
      return;
    }
    const digit = /^[1-9]$/.test(event.key) ? Number(event.key) : 0;
    const label = digit > 0 ? labels[digit - 1] : undefined;
    if (label) {
      event.preventDefault();
      select(label);
    }
  });
  useEffect(() => {
    if (!enabled) {
      return;
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [enabled]);
  return usePersistCallback((event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (
      !disabled &&
      confirm &&
      event.key === 'Enter' &&
      !event.nativeEvent.isComposing &&
      event.nativeEvent.keyCode !== 229
    ) {
      event.preventDefault();
      event.stopPropagation();
      confirm();
    }
  });
}
