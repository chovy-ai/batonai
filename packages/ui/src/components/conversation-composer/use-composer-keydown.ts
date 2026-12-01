import { usePersistCallback } from '../../hooks/use-persist-callback';

interface PickerKeys {
  open: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
}

/** Escape closes the active picker first; a subsequent Escape cancels the enclosing edit. */
export function useComposerKeydown(
  commands: PickerKeys,
  references: PickerKeys,
  cancel?: () => void,
  history?: (event: KeyboardEvent) => void,
  shortcut?: (event: KeyboardEvent) => void,
) {
  return usePersistCallback((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) {
      return;
    }
    if (commands.open) {
      commands.onKeyDown(event);
    } else if (references.open) {
      references.onKeyDown(event);
    }
    if (event.defaultPrevented) {
      return;
    }
    if (event.key === 'Escape' && cancel) {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (!commands.open && !references.open) {
      shortcut?.(event);
      if (!event.defaultPrevented) {
        history?.(event);
      }
    }
  });
}
