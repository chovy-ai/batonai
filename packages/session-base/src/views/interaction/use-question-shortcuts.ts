import { usePersistCallback } from '@batonai/ui';
import type { KeyboardEvent } from 'react';

export function useQuestionShortcuts({
  blocked,
  options,
  onSelect,
  onConfirm,
  ready,
}: {
  readonly blocked: boolean;
  readonly options?: readonly { label: string }[];
  readonly onSelect: (value: string) => void;
  readonly onConfirm: () => void;
  readonly ready: boolean;
}) {
  return usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    const { key, target } = event;
    if (
      blocked ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      !(target instanceof HTMLElement)
    ) {
      return;
    }

    if (key === 'Enter' && !target.closest('[data-slot=conversation-question-actions]')) {
      event.preventDefault();
      if (ready) {
        onConfirm();
      }
      return;
    }
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target.isContentEditable
    ) {
      return;
    }
    const option = /^[1-9]$/.test(key) ? options?.[Number(key) - 1] : undefined;
    if (option) {
      event.preventDefault();
      onSelect(option.label);
    }
  });
}
