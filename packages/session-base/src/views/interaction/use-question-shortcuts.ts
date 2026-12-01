import { usePersistCallback } from '@batonai/ui';
import { type KeyboardEvent as ReactKeyboardEvent, type RefObject, useEffect } from 'react';

function acceptsShortcut(event: KeyboardEvent): boolean {
  return !(
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  );
}

const editable =
  'input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=combobox]';
const overlay = '[role=dialog], [aria-modal=true], [role=menu], [role=listbox]';

export function useQuestionShortcuts({
  panel,
  multiSelect,
  blocked,
  options,
  onSelect,
  onConfirm,
  ready,
}: {
  readonly panel: RefObject<HTMLElement | null>;
  readonly multiSelect: boolean;
  readonly blocked: boolean;
  readonly options?: readonly { label: string }[];
  readonly onSelect: (value: string) => void;
  readonly onConfirm: () => void;
  readonly ready: boolean;
}) {
  const selectDigit = usePersistCallback((event: KeyboardEvent) => {
    if (
      blocked ||
      !acceptsShortcut(event) ||
      !(event.target instanceof HTMLElement) ||
      event.target.closest(editable) ||
      event.target.closest(overlay) ||
      !/^[1-9]$/.test(event.key)
    ) {
      return;
    }
    const option = options?.[Number(event.key) - 1];
    if (option) {
      event.preventDefault();
      onSelect(option.label);
    }
  });
  useEffect(() => {
    const element = panel.current;
    if (!element || !multiSelect || blocked || !options?.length) {
      return;
    }
    const doc = element.ownerDocument;
    const onKey = (event: KeyboardEvent) => {
      if (!element.getClientRects().length || element.closest('[inert]')) {
        return;
      }
      const detail = element.closest('[data-slot=conversation-split-detail]');
      if (
        event.target === doc.body ||
        (event.target instanceof Node && detail?.contains(event.target))
      ) {
        selectDigit(event);
      }
    };
    doc.addEventListener('keydown', onKey);
    return () => doc.removeEventListener('keydown', onKey);
  }, [panel, multiSelect, options, blocked]);

  return usePersistCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (blocked || !acceptsShortcut(event.nativeEvent) || !(event.target instanceof HTMLElement)) {
      return;
    }
    if (
      event.key === 'Enter' &&
      !event.target.closest('[data-slot=conversation-question-actions], button[aria-expanded]')
    ) {
      event.preventDefault();
      if (ready) {
        onConfirm();
      }
    } else {
      selectDigit(event.nativeEvent);
    }
  });
}
