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
) {
  return usePersistCallback((event: KeyboardEvent) => {
    if (commands.open) {
      commands.onKeyDown(event);
    }
    if (!event.defaultPrevented) {
      references.onKeyDown(event);
    }
    if (
      !event.defaultPrevented &&
      event.key === 'Escape' &&
      !event.isComposing &&
      event.keyCode !== 229 &&
      cancel
    ) {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  });
}
